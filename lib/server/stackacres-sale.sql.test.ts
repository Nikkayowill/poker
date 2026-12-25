import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

/** Opt-in, like stackacres-atomic-commit.sql.test.ts: set STACKACRES_PG_CONTAINER to a running Postgres. */
const CONTAINER = process.env.STACKACRES_PG_CONTAINER;
const run = promisify(execFile);
const migration = (name: string) => readFileSync(join(process.cwd(), "supabase/migrations", name), "utf8");

async function psql(sql: string): Promise<string> {
  const child = run("docker", ["exec", "-i", CONTAINER!, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-F", "|", "-q"], {
    maxBuffer: 1 << 24,
  });
  child.child.stdin!.end(sql);
  return (await child).stdout.trim();
}

const FARM = "00000000-0000-0000-0000-000000000001";
const GENERATION = "00000000-0000-0000-0000-0000000000aa";

describe.skipIf(!CONTAINER)("record_stackacres_sale on real Postgres", () => {
  beforeAll(async () => {
    // Only the tables the function touches, then the real upkeep and sale migrations.
    await psql(`
      drop schema public cascade; create schema public;
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      end $$;
      create table public.profiles (id uuid primary key);
      create table public.stackacres_save_slots (farm_profile_id uuid, generation uuid, farm_cleared boolean);
      create table public.homestead_action_revisions (profile_id uuid primary key, rev bigint not null);
      create function public.lock_homestead_revision(p uuid) returns void language sql as
        'insert into public.homestead_action_revisions values (p, 0) on conflict do nothing';
      create table public.homestead_upkeep (profile_id uuid, day date, bushels integer not null,
        updated_at timestamptz default now(), primary key (profile_id, day));
      create table public.homestead_processing_inventory (profile_id uuid, item text, quantity integer not null,
        updated_at timestamptz default now());
      insert into public.profiles values ('${FARM}');
      insert into public.stackacres_save_slots values ('${FARM}', '${GENERATION}', false);
      insert into public.homestead_processing_inventory (profile_id, item, quantity) values ('${FARM}', 'eggs', 4);
    `);
    await psql(migration("20261005232340_stackacres_take_upkeep.sql"));
    await psql(migration("20261225004557_stackacres_sale_receipts.sql"));
  });

  const sell = (key: string, quantity: number, generation = GENERATION) =>
    psql(`select record_stackacres_sale('${FARM}','${generation}','${key}','general-store','eggs',${quantity},10,'2026-12-24',5)->>'kind'`);

  it("records one sale for two concurrent calls with the same key", async () => {
    expect((await Promise.all([sell("a", 2), sell("a", 2)])).sort()).toEqual(["replay", "sold"]);
    expect(await psql(`select quantity from homestead_processing_inventory`)).toBe("2");
    expect(await psql(`select gross, net, paid_at is null from stackacres_sale_receipts`)).toBe("20|15|t");
    expect(await psql(`select bushels from homestead_upkeep`)).toBe("5");
    expect(await psql(`select rev from homestead_action_revisions`)).toBe("1");
  });

  it("changes nothing on a conflicting key, a short shelf or a replaced save", async () => {
    expect(await sell("a", 1)).toBe("conflict");
    expect(await sell("b", 3)).toBe("short");
    expect(await sell("c", 1, "00000000-0000-0000-0000-0000000000bb")).toBe("stale");
    expect(await psql(`select quantity from homestead_processing_inventory`)).toBe("2");
    expect(await psql(`select count(*) from stackacres_sale_receipts`)).toBe("1");
  });
});
