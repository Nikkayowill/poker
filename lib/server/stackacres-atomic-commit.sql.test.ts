import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Runs the real migration SQL against a real Postgres and races real sessions. Opt-in, because it
 * needs a container:
 *
 *   docker run -d --rm --name sa-atomic-test -e POSTGRES_PASSWORD=test postgres:16
 *   STACKACRES_PG_CONTAINER=sa-atomic-test pnpm vitest run lib/server/stackacres-atomic-commit.sql.test.ts
 *
 * The schema is the repo's own migration files laid over a stub `profiles` table, so the functions
 * under test are the shipped ones, not copies.
 */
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

/** psql output of the last statement, or the error text when the statement fails. */
async function tryPsql(sql: string): Promise<string> {
  try {
    return await psql(sql);
  } catch (error) {
    return `ERROR ${(error as { stderr?: string }).stderr ?? String(error)}`;
  }
}

const P1 = "00000000-0000-0000-0000-000000000001";
const P2 = "00000000-0000-0000-0000-000000000002";
const NODE = "stone:mine-1";

describe.skipIf(!CONTAINER)("atomic commits against real Postgres", () => {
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
      insert into public.profiles (id, display_name) values ('${P1}', 'one'), ('${P2}', 'two');
    `);
    // The repo's own files, in order. The new migration comes last, on rows that already exist, so
    // the NOT NULL DEFAULT 1 column proves it fills them without a backfill pass.
    for (const file of [
      "20260912210952_stackacres_action_revisions.sql",
      "20260919030802_stackacres_wood_nodes.sql",
      "20260919030825_stackacres_stone_nodes.sql",
      "20260920225058_stackacres_wood_stone_inventory.sql",
      "20261220222939_stackacres_save_slots.sql",
      "20261221024222_stackacres_atomic_commits.sql",
      "20261221105707_stackacres_slot_one_cleared.sql",
    ]) {
      await psql(migration(file));
    }
  });

  it("gives existing profiles revision 1 and refuses NULL", async () => {
    expect(await psql(`select farmer_look_rev from public.profiles order by display_name`)).toBe("1\n1");
    expect(
      await psql(`select is_nullable, column_default from information_schema.columns where table_name = 'profiles' and column_name = 'farmer_look_rev'`),
    ).toBe("NO|1");
  });

  it("(a) rejects a stale expected revision with the server's state and does not overwrite", async () => {
    const first = await psql(`select ok, revision, state from public.save_farmer_wardrobe('${P1}', 1, '{"look":"first"}')`);
    expect(first).toBe(`t|2|{"look": "first"}`);
    const stale = await psql(`select ok, revision, state from public.save_farmer_wardrobe('${P1}', 1, '{"look":"stale tab"}')`);
    expect(stale).toBe(`f|2|{"look": "first"}`);
    expect(await psql(`select avatar_config->'farmer', farmer_look_rev from public.profiles where id = '${P1}'`)).toBe(`{"look": "first"}|2`);
  });

  it("(a) makes a second save wait on the first's lock, then conflict instead of overwriting", async () => {
    await psql(`update public.profiles set farmer_look_rev = 1, avatar_config = null where id = '${P2}'`);
    // Session A holds the row open for a second; session B starts while it is held.
    const a = psql(`begin;
      select ok, revision from public.save_farmer_wardrobe('${P2}', 1, '{"look":"a"}');
      select pg_sleep(1.2);
      commit;`);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const startedB = Date.now();
    const b = await psql(`select ok, revision, state from public.save_farmer_wardrobe('${P2}', 1, '{"look":"b"}')`);
    const waitedMs = Date.now() - startedB;
    expect(await a).toContain("t|2");
    expect(b).toBe(`f|2|{"look": "a"}`);
    expect(waitedMs).toBeGreaterThan(500);
    expect(await psql(`select avatar_config->'farmer', farmer_look_rev from public.profiles where id = '${P2}'`)).toBe(`{"look": "a"}|2`);
  });

  it("(b) lets only one of two overlapping swings at the same tree version land, paying and bumping once", async () => {
    await psql(`insert into public.homestead_wood_nodes (profile_id, node_id, hits_remaining, version) values ('${P1}', 'tree-a', 3, 1)`);
    const swing = `select landed, hits_remaining, version, revision from public.chop_stackacres_wood_node('${P1}', 'tree-a', 1, 2, null, 2)`;
    const [a, b] = await Promise.all([psql(swing), psql(swing)]);
    expect([a, b].sort()).toEqual(["f|2|2|", "t|2|2|1"]);
    expect(await psql(`select quantity from public.homestead_processing_inventory where profile_id = '${P1}' and item = 'wood'`)).toBe("2");
    expect(await psql(`select rev from public.homestead_action_revisions where profile_id = '${P1}'`)).toBe("1");
  });

  it("(b) rolls the whole swing back when the shelf credit fails", async () => {
    await psql(`insert into public.homestead_wood_nodes (profile_id, node_id, hits_remaining, version) values ('${P1}', 'tree-b', 3, 1)`);
    // The shelf credit fails after the tree has already been written inside the function.
    await psql(`create function public.fail_shelf() returns trigger language plpgsql as $$ begin raise exception 'shelf is down'; end $$;
                create trigger fail_shelf before insert or update on public.homestead_processing_inventory
                  for each row execute function public.fail_shelf()`);
    const out = await tryPsql(`select * from public.chop_stackacres_wood_node('${P1}', 'tree-b', 1, 2, null, 1)`);
    await psql(`drop trigger fail_shelf on public.homestead_processing_inventory; drop function public.fail_shelf()`);
    expect(out).toMatch(/^ERROR/);
    expect(await psql(`select hits_remaining, version from public.homestead_wood_nodes where profile_id = '${P1}' and node_id = 'tree-b'`)).toBe("3|1");
    expect(await psql(`select rev from public.homestead_action_revisions where profile_id = '${P1}'`)).toBe("1");
  });

  it("(b) never lets concurrent boulder swings land past the node's hits, and counts each landed one once", async () => {
    // The node breaks after 4 landed swings; fire 7 sessions at once.
    const swing = `select landed, yield_amount, revision from public.mine_stackacres_stone_node_for_profile('${P2}', '${NODE}', 'sweet', now())`;
    const results = await Promise.all(Array.from({ length: 7 }, () => psql(swing)));
    const landed = results.filter((row) => row.startsWith("t|"));
    expect(landed).toHaveLength(4);
    const revisions = landed.map((row) => Number(row.split("|")[2])).sort((x, y) => x - y);
    expect(revisions).toEqual([1, 2, 3, 4]);
    expect(await psql(`select quantity from public.homestead_processing_inventory where profile_id = '${P2}' and item = 'stone'`)).toBe("8");
    expect(await psql(`select rev from public.homestead_action_revisions where profile_id = '${P2}'`)).toBe("4");
    expect(await psql(`select hits_remaining from public.homestead_stone_nodes where node_id = '${NODE}'`)).toBe("0");
  });

  it("refuses a save-slot reset when the farm moved since the list was read, and wipes when it matches", async () => {
    await psql(`insert into public.homestead_wood_nodes (profile_id, node_id) values ('${P2}', 'tree-c')`);
    const slots = await psql(`select slot_number, farm_revision from public.list_stackacres_save_slots_v2('${P2}') where slot_number = 1`);
    expect(slots).toBe("1|4");
    const stale = await psql(`select ok, farm_revision, was_reset from public.reset_stackacres_save_slot_if_unchanged('${P2}', 1::smallint, 3::bigint)`);
    expect(stale).toBe("f|4|f");
    expect(await psql(`select count(*) from public.homestead_wood_nodes where profile_id = '${P2}'`)).toBe("1");
    const fresh = await psql(`select ok, farm_revision, was_reset from public.reset_stackacres_save_slot_if_unchanged('${P2}', 1::smallint, 4::bigint)`);
    expect(fresh).toBe("t|4|t");
    expect(await psql(`select count(*) from public.homestead_wood_nodes where profile_id = '${P2}'`)).toBe("0");
  });

  it("flags a deleted slot 1 as cleared until a farm is started there again", async () => {
    const flags = `select slot_number, farm_cleared, farm_name, last_played_at is not null from public.list_stackacres_save_slots_v2('${P2}') order by slot_number`;
    expect(await psql(flags)).toBe("1|t||f\n2|f||f\n3|f||f");
    await psql(`select public.activate_stackacres_save_slot('${P2}', 1::smallint, 'Maple')`);
    expect(await psql(flags)).toBe("1|t|Maple|t\n2|f||f\n3|f||f");
  });
});
