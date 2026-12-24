import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Real Postgres, opt-in (run one SQL suite at a time; each resets the public schema):
 *   STACKACRES_PG_CONTAINER=<running postgres:16> pnpm vitest run lib/server/stackacres-atomic-swing.sql.test.ts
 * Covers the swing transactions that carry energy and Forestry XP.
 */
const CONTAINER = process.env.STACKACRES_PG_CONTAINER;
const run = promisify(execFile);
const MIGRATIONS = join(process.cwd(), "supabase/migrations");
const migration = (name: string) => readFileSync(join(MIGRATIONS, name), "utf8");

async function psql(sql: string): Promise<string> {
  const child = run("docker", ["exec", "-i", CONTAINER!, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-At", "-F", "|", "-q"], { maxBuffer: 1 << 24 });
  child.child.stdin!.end(sql);
  return (await child).stdout.trim();
}
async function tryPsql(sql: string): Promise<string> {
  try {
    return await psql(sql);
  } catch (error) {
    return `ERROR ${(error as { stderr?: string }).stderr ?? String(error)}`;
  }
}

const P = "00000000-0000-0000-0000-0000000000c1";
const T0 = "2026-12-21T00:00:00Z";
const NODE = "stone:mine-1";

/** A chop at tree `tree`: expects tree version `v`, energy version `ev`, leaves `energy` energy, pays 2 Wood and 3 XP. */
const chop = (tree: string, v: number, ev: number, energy: number) =>
  `select status, hits_remaining, version, revision from public.chop_stackacres_wood_node_spend('${P}', '${tree}', ${v}, 2, null, 2, ${ev}, ${energy}, '${T0}', 3)`;
const energyRow = () => psql(`select coalesce((select level || '/' || version from public.homestead_energy where profile_id = '${P}'), 'none')`);
const xp = () => psql(`select coalesce((select xp from public.homestead_skills where profile_id = '${P}' and skill = 'forestry'), 0)`);
const wood = () => psql(`select coalesce((select quantity from public.homestead_processing_inventory where profile_id = '${P}' and item = 'wood'), 0)`);
const rev = () => psql(`select coalesce((select rev from public.homestead_action_revisions where profile_id = '${P}'), 0)`);

describe.skipIf(!CONTAINER)("swing transactions with energy and XP, real Postgres", () => {
  beforeAll(async () => {
    await psql(`
      drop schema public cascade; create schema public;
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      end $$;
      create table public.profiles (id uuid primary key default gen_random_uuid(), session_token uuid, display_name text, initials text,
        avatar_preset text, avatar_url text, avatar_path text, accent text, avatar_config jsonb, equipped jsonb,
        homestead_access boolean, gold_balance int, unlimited_gold boolean);
      create table public.player_sessions (token uuid primary key, display_name text);
      create table public.homestead_farm_reactions (farm_profile_id uuid, viewer_profile_id uuid);
      create table public.homestead_processing_inventory (profile_id uuid not null references public.profiles(id) on delete cascade,
        item text not null check (item in ('wheat','flour','wood','stone')), quantity integer not null default 0 check (quantity >= 0),
        updated_at timestamptz not null default now(), primary key (profile_id, item));
      create table public.homestead_energy (profile_id uuid primary key references public.profiles(id) on delete cascade,
        level integer not null check (level >= 0 and level <= 100), updated_at timestamptz not null,
        version bigint not null default 1 check (version > 0));
      insert into public.profiles (id, display_name) values ('${P}', 'swinger');
    `);
    for (const file of [
      "20260912210952_stackacres_action_revisions.sql",
      "20260919030802_stackacres_wood_nodes.sql",
      "20260919030825_stackacres_stone_nodes.sql",
      "20260920225058_stackacres_wood_stone_inventory.sql",
      "20261212142455_stackacres_skills.sql",
      "20261220222939_stackacres_save_slots.sql",
      "20261221024222_stackacres_atomic_commits.sql",
      "20261224022229_stackacres_atomic_swing_energy_xp.sql",
    ]) {
      await psql(migration(file));
    }
  });

  const reset = async () => {
    await psql(`delete from public.homestead_wood_nodes; delete from public.homestead_energy; delete from public.homestead_skills;
                delete from public.homestead_processing_inventory; delete from public.homestead_action_revisions;
                insert into public.homestead_wood_nodes (profile_id, node_id, hits_remaining, version) values
                  ('${P}', 'tree-a', 3, 1), ('${P}', 'tree-b', 3, 1), ('${P}', 'tree-c', 3, 1), ('${P}', 'tree-d', 3, 1)`);
  };

  it("a landed chop writes the tree, the Wood, the energy, the XP and one revision together", async () => {
    await reset();
    expect(await psql(chop("tree-a", 1, 0, 98))).toBe("landed|2|2|1");
    expect(await wood()).toBe("2");
    expect(await energyRow()).toBe("98/1");
    expect(await xp()).toBe("3");
    expect(await rev()).toBe("1");
  });

  it("a stale energy version changes nothing at all", async () => {
    await reset();
    await psql(chop("tree-a", 1, 0, 98));
    expect(await psql(chop("tree-b", 1, 0, 96))).toBe("energy_stale|||");
    expect(await energyRow()).toBe("98/1");
    expect(await psql(`select version from public.homestead_wood_nodes where node_id = 'tree-b'`)).toBe("1");
    expect(await wood()).toBe("2");
    expect(await xp()).toBe("3");
    expect(await rev()).toBe("1");
  });

  it("a stale tree spends no energy and pays nothing, so no refund is needed", async () => {
    await reset();
    await psql(`update public.homestead_wood_nodes set version = 5 where node_id = 'tree-a'`);
    expect(await psql(chop("tree-a", 1, 0, 98))).toBe("node_stale|3|5|");
    expect(await energyRow()).toBe("none");
    expect(await wood()).toBe("0");
    expect(await xp()).toBe("0");
    expect(await rev()).toBe("0");
  });

  it("a failure partway rolls the whole swing back, tree and energy included", async () => {
    await reset();
    await psql(`create or replace function public.fail_xp() returns trigger language plpgsql as $$ begin raise exception 'xp is down'; end $$;
                create trigger fail_xp before insert or update on public.homestead_skills for each row execute function public.fail_xp()`);
    const out = await tryPsql(chop("tree-a", 1, 0, 98));
    await psql(`drop trigger fail_xp on public.homestead_skills`);
    expect(out).toMatch(/xp is down/);
    expect(await psql(`select hits_remaining || '/' || version from public.homestead_wood_nodes where node_id = 'tree-a'`)).toBe("3/1");
    expect(await energyRow()).toBe("none");
    expect(await wood()).toBe("0");
    expect(await rev()).toBe("0");
  });

  it("rejects an energy level the table could not hold, before writing anything", async () => {
    await reset();
    expect(await tryPsql(chop("tree-a", 1, 0, 101))).toContain("22023");
    expect(await tryPsql(chop("tree-a", 1, 0, -1))).toContain("22023");
    expect(await rev()).toBe("0");
  });

  it("four chops at once on four trees: each retries on the energy version and all land, energy and XP exact", async () => {
    await reset();
    // Each racer reads the version, then commits; a loser re-reads and tries again, as the service does.
    const racer = async (tree: string) => {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const ev = Number((await psql(`select coalesce((select version from public.homestead_energy where profile_id = '${P}'), 0)`)));
        const level = ev === 0 ? 98 : Number((await energyRow()).split("/")[0]) - 2;
        const out = await psql(chop(tree, 1, ev, level));
        if (out.startsWith("landed")) return out;
      }
      return "gave up";
    };
    const outs = await Promise.all(["tree-a", "tree-b", "tree-c", "tree-d"].map(racer));
    expect(outs.every((o) => o.startsWith("landed"))).toBe(true);
    expect(await energyRow()).toBe("92/4");
    expect(await xp()).toBe("12");
    expect(await wood()).toBe("8");
    expect(await rev()).toBe("4");
  });

  it("two chops racing at the same tree and energy version: exactly one lands and the loser spends nothing", async () => {
    await reset();
    const [a, b] = await Promise.all([psql(chop("tree-a", 1, 0, 98)), psql(chop("tree-a", 1, 0, 98))]);
    expect([a, b].filter((row) => row.startsWith("landed"))).toHaveLength(1);
    expect([a, b].filter((row) => row.startsWith("energy_stale") || row.startsWith("node_stale"))).toHaveLength(1);
    expect(await energyRow()).toBe("98/1");
    expect(await xp()).toBe("3");
    expect(await wood()).toBe("2");
    expect(await rev()).toBe("1");
  });

  const mine = (swing: number, brk: number) =>
    `select landed, broke, yield_amount > 0, revision from public.mine_stackacres_stone_node_with_xp('${P}', '${NODE}', 'sweet', '${T0}', ${swing}, ${brk})`;

  it("a landed boulder swing pays Stone, XP and one revision together; the breaking swing adds its extra", async () => {
    await reset();
    expect(await psql(mine(1, 2))).toMatch(/^t\|f\|t\|1$/);
    expect(await xp()).toBe("1");
    // Swing until it breaks: every landed swing is 1 XP, the one that breaks it is 3.
    let swings = 1;
    let last = "";
    while (!last.startsWith("t|t")) {
      last = await psql(mine(1, 2));
      swings += 1;
      expect(swings).toBeLessThan(20);
    }
    expect(await xp()).toBe(String(swings + 2));
    expect(await rev()).toBe(String(swings));
    // A swing at a broken rock does not land: no XP, no revision.
    expect(await psql(mine(1, 2))).toMatch(/^f\|/);
    expect(await xp()).toBe(String(swings + 2));
    expect(await rev()).toBe(String(swings));
  });

  it("is not callable by anon or authenticated", async () => {
    for (const sig of [
      "public.chop_stackacres_wood_node_spend(uuid,text,bigint,integer,timestamptz,integer,bigint,integer,timestamptz,integer)",
      "public.mine_stackacres_stone_node_with_xp(uuid,text,text,timestamptz,integer,integer)",
    ]) {
      expect(await psql(`select has_function_privilege('anon', '${sig}', 'execute') or has_function_privilege('authenticated', '${sig}', 'execute')`)).toBe("f");
    }
  });
});
