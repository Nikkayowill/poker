import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

// Opt in with STACKACRES_PG_CONTAINER pointing to a disposable Postgres 16 container.
const CONTAINER = process.env.STACKACRES_PG_CONTAINER;
const run = promisify(execFile);
const MIGRATIONS = join(process.cwd(), "supabase/migrations");
const migration = (name: string) => readFileSync(join(MIGRATIONS, name), "utf8");

async function psql(sql: string): Promise<string> {
  const child = run("docker", ["exec", "-i", CONTAINER!, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-F", "|", "-q"], {
    maxBuffer: 1 << 24,
  });
  child.child.stdin!.end(sql);
  return (await child).stdout.trim();
}

const P1 = "00000000-0000-0000-0000-000000000001";

const harvest = [
  { item: "wheat", quantity: 2 },
  { item: "carrot", quantity: 3 },
];

function credit(lines: unknown[]) {
  return psql(`select public.credit_homestead_harvest('${P1}', '${JSON.stringify(lines)}'::jsonb)`);
}

function state() {
  return psql(`
    select item, quantity from public.homestead_processing_inventory where profile_id = '${P1}' order by item;
    select rev from public.homestead_action_revisions where profile_id = '${P1}';
  `);
}

describe.skipIf(!CONTAINER)("credit_homestead_harvest against real Postgres", () => {
  beforeAll(async () => {
    await psql(`
      drop schema public cascade; create schema public;
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      end $$;
      create table public.profiles (
        id uuid primary key default gen_random_uuid(), session_token uuid, display_name text, initials text,
        avatar_preset text, avatar_url text, avatar_path text, accent text, avatar_config jsonb, equipped jsonb,
        homestead_access boolean, gold_balance int, unlimited_gold boolean);
      create table public.player_sessions (token uuid primary key, display_name text);
      create table public.homestead_farm_reactions (farm_profile_id uuid, viewer_profile_id uuid);
      create table public.homestead_processing_inventory (
        profile_id uuid not null references public.profiles(id) on delete cascade,
        item text not null check (item in ('wheat', 'flour', 'wood', 'stone')),
        quantity integer not null default 0 check (quantity >= 0),
        updated_at timestamptz not null default now(),
        primary key (profile_id, item));
      insert into public.profiles (id, display_name) values ('${P1}', 'one');
    `);
    for (const file of [
      "20260912210952_stackacres_action_revisions.sql",
      "20260919030802_stackacres_wood_nodes.sql",
      "20260919030825_stackacres_stone_nodes.sql",
      "20260920225058_stackacres_wood_stone_inventory.sql",
      "20261220222939_stackacres_save_slots.sql",
      "20261221010000_stackacres_atomic_commits.sql",
      "20261221020000_stackacres_atomic_harvest_credit.sql",
    ]) {
      await psql(migration(file));
    }
  });

  beforeEach(async () => {
    await psql(`
      delete from public.homestead_processing_inventory where profile_id = '${P1}';
      delete from public.homestead_action_revisions where profile_id = '${P1}';
    `);
  });

  it("pays every line and advances once per harvest", async () => {
    expect(await credit(harvest)).toBe("1");
    expect(await state()).toBe("carrot|3\nwheat|2\n1");
    expect(await credit(harvest)).toBe("2");
    expect(await state()).toBe("carrot|6\nwheat|4\n2");
  });

  it.each([
    { item: "wheat", quantity: 0 },
    { item: "wheat", quantity: -1 },
    { item: "wheat", quantity: 10001 },
    { quantity: 1 },
    { item: "unknown_crop", quantity: 1 },
  ])("rejects %j without paying any line or advancing", async (invalid) => {
    await credit(harvest);
    const error = invalid.item === "unknown_crop"
      ? "homestead_processing_inventory_item_check"
      : "Invalid harvest credit";
    await expect(credit([harvest[0], invalid, harvest[1]])).rejects.toMatchObject({
      stderr: expect.stringContaining(error),
    });
    expect(await state()).toBe("carrot|3\nwheat|2\n1");
  });

  it("sums 12 concurrent sessions and returns each revision exactly once", async () => {
    const revisions = await Promise.all(Array.from({ length: 12 }, () => credit(harvest)));
    expect(revisions.map(Number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(await state()).toBe("carrot|36\nwheat|24\n12");
  });

  it.each(["anon", "authenticated"])("denies execute to %s", async (role) => {
    expect(await psql(`
      select has_function_privilege('${role}', 'public.credit_homestead_harvest(uuid,jsonb)', 'EXECUTE')
    `)).toBe("f");
  });
});
