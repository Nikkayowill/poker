import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

// Adversarial tests. Run: docker run -d --rm --name sa-tester-pg -e POSTGRES_PASSWORD=test postgres:16
// STACKACRES_PG_CONTAINER=sa-tester-pg npx vitest run lib/server/stackacres-atomic-commit.tester.sql.test.ts
const CONTAINER = process.env.STACKACRES_PG_CONTAINER;
const run = promisify(execFile);
const MIGRATIONS = join(process.cwd(), "supabase/migrations");
const migration = (name: string) => readFileSync(join(MIGRATIONS, name), "utf8");

async function psql(sql: string): Promise<string> {
  const child = run("docker", ["exec", "-i", CONTAINER!, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-F", "|", "-q"], { maxBuffer: 1 << 24 });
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
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

describe.skipIf(!CONTAINER)("tester: atomic commits adversarial", () => {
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
      insert into public.profiles (id, display_name) select ('00000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'p' || g from generate_series(1, 20) g;
    `);
    for (const file of [
      "20260912210952_stackacres_action_revisions.sql",
      "20260919030802_stackacres_wood_nodes.sql",
      "20260919030825_stackacres_stone_nodes.sql",
      "20260920225058_stackacres_wood_stone_inventory.sql",
      "20261220222939_stackacres_save_slots.sql",
      "20261221024222_stackacres_atomic_commits.sql",
    ]) await psql(migration(file));
  });

  it("wardrobe: revision 0 / negative / huge conflict without writing", async () => {
    for (const rev of ["0", "-1", "9223372036854775807"]) {
      expect(await psql(`select ok, revision from public.save_farmer_wardrobe('${id(1)}', ${rev}, '{"x":1}')`)).toBe("f|1");
    }
    expect(await psql(`select avatar_config is null from public.profiles where id='${id(1)}'`)).toBe("t");
    expect(await tryPsql(`select * from public.save_farmer_wardrobe('${id(1)}', 9223372036854775808, '{}')`)).toMatch(/^ERROR|^f/);
  });

  it("wardrobe: unknown profile raises, null state stores json null under farmer", async () => {
    expect(await tryPsql(`select * from public.save_farmer_wardrobe('${id(999)}', 1, '{}')`)).toMatch(/Player profile not found/);
    expect(await psql(`select ok, revision, state from public.save_farmer_wardrobe('${id(2)}', 1, null)`)).toMatch(/^t\|2/);
    expect(await psql(`select avatar_config from public.profiles where id='${id(2)}'`)).toBe(`{"farmer": null}`);
  });

  it("wardrobe: preserves other avatar_config keys and handles non-object avatar_config", async () => {
    await psql(`update public.profiles set avatar_config='{"keep":1}' where id='${id(3)}'`);
    await psql(`select * from public.save_farmer_wardrobe('${id(3)}', 1, '{"a":1}')`);
    expect(await psql(`select avatar_config from public.profiles where id='${id(3)}'`)).toBe(`{"keep": 1, "farmer": {"a": 1}}`);
    await psql(`update public.profiles set avatar_config='[1,2]'::jsonb where id='${id(4)}'`);
    const out = await tryPsql(`select * from public.save_farmer_wardrobe('${id(4)}', 1, '{"a":1}')`);
    console.log("array avatar_config result:", out);
  });

  it("wardrobe: 12 concurrent saves at one revision, exactly one wins", async () => {
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) => psql(`select ok, revision from public.save_farmer_wardrobe('${id(5)}', 1, '{"n":${i}}')`)),
    );
    expect(results.filter((r) => r.startsWith("t|"))).toHaveLength(1);
    expect(results.filter((r) => r === "f|2")).toHaveLength(11);
    expect(await psql(`select farmer_look_rev from public.profiles where id='${id(5)}'`)).toBe("2");
  });

  it("chop: p_wood 0 pays nothing but bumps; 51 and negatives raise and change nothing", async () => {
    const p = id(6);
    await psql(`insert into public.homestead_wood_nodes (profile_id,node_id,hits_remaining,version) values ('${p}','t',3,1)`);
    expect(await psql(`select landed, revision from public.chop_stackacres_wood_node('${p}','t',1,2,null,0)`)).toBe("t|1");
    expect(await psql(`select count(*) from public.homestead_processing_inventory where profile_id='${p}'`)).toBe("0");
    for (const args of ["2,2,null,51", "2,2,null,-1", "2,-1,null,1"]) {
      expect(await tryPsql(`select * from public.chop_stackacres_wood_node('${p}','t',${args})`)).toMatch(/^ERROR/);
    }
    expect(await psql(`select hits_remaining, version from public.homestead_wood_nodes where profile_id='${p}'`)).toBe("2|2");
    expect(await psql(`select rev from public.homestead_action_revisions where profile_id='${p}'`)).toBe("1");
  });

  it("chop: felling swing sets felled_at; regrow swing resets; missing node and stale version do not bump", async () => {
    const p = id(7);
    await psql(`insert into public.homestead_wood_nodes (profile_id,node_id,hits_remaining,version) values ('${p}','t',1,1)`);
    expect(await psql(`select landed, hits_remaining, felled_at is not null, version, revision from public.chop_stackacres_wood_node('${p}','t',1,0,now(),3)`)).toBe("t|0|t|2|1");
    expect(await psql(`select landed, hits_remaining, felled_at is not null, version, revision from public.chop_stackacres_wood_node('${p}','t',2,3,null,0)`)).toBe("t|3|f|3|2");
    expect(await psql(`select landed, revision from public.chop_stackacres_wood_node('${p}','t',2,1,null,1)`)).toBe("f|");
    expect(await psql(`select landed, hits_remaining, version from public.chop_stackacres_wood_node('${p}','nope',1,1,null,1)`)).toBe("f||");
    expect(await psql(`select quantity from public.homestead_processing_inventory where profile_id='${p}' and item='wood'`)).toBe("3");
    expect(await psql(`select rev from public.homestead_action_revisions where profile_id='${p}'`)).toBe("2");
  });

  it("chop: unknown profile with no node row does not create revision/inventory rows", async () => {
    expect(await psql(`select landed from public.chop_stackacres_wood_node('${id(888)}','t',1,1,null,1)`)).toBe("f");
  });

  it("stone: breaks, stays broken before 18 min, regrows exactly at 18 min via p_now", async () => {
    const p = id(8);
    const base = "2030-01-01T00:00:00Z";
    const swing = (at: string) => `select landed, broke, yield_amount, hits_remaining, revision from public.mine_stackacres_stone_node_for_profile('${p}','stone:mine-2','hit','${at}')`;
    const outs: string[] = [];
    for (let i = 0; i < 4; i++) outs.push(await psql(swing(base)));
    expect(outs[3]).toMatch(/^t\|t\|1\|0\|4$/);
    expect(await psql(swing("2030-01-01T00:17:59Z"))).toBe("f|f|0|0|");
    expect(await psql(swing("2030-01-01T00:18:00Z"))).toBe("t|f|1|3|5");
    expect(await psql(`select quantity from public.homestead_processing_inventory where profile_id='${p}' and item='stone'`)).toBe("5");
  });

  it("stone: unknown node id raises and bumps nothing; invalid quality raises", async () => {
    const p = id(9);
    expect(await tryPsql(`select * from public.mine_stackacres_stone_node_for_profile('${p}','stone:nope','hit',now())`)).toMatch(/No such stone node/);
    expect(await tryPsql(`select * from public.mine_stackacres_stone_node_for_profile('${p}','stone:mine-1','bogus',now())`)).toMatch(/Invalid swing quality/);
    expect(await psql(`select count(*) from public.homestead_action_revisions where profile_id='${p}'`)).toBe("0");
  });

  it("revision is gapless and unique under 20 concurrent mixed swings", async () => {
    const p = id(10);
    await psql(`insert into public.homestead_wood_nodes (profile_id,node_id,hits_remaining,version) select '${p}','w'||g,3,1 from generate_series(1,10) g`);
    const jobs: Promise<string>[] = [];
    for (let i = 1; i <= 10; i++) jobs.push(psql(`select landed, revision from public.chop_stackacres_wood_node('${p}','w${i}',1,2,null,1)`));
    for (let i = 0; i < 10; i++) jobs.push(psql(`select landed, revision from public.mine_stackacres_stone_node_for_profile('${p}','stone:mine-3','hit',now())`));
    const rows = (await Promise.all(jobs)).map((r) => r.split("|"));
    const revs = rows.filter((r) => r[0] === "t").map((r) => Number(r[1])).sort((a, b) => a - b);
    expect(revs).toEqual(revs.map((_, i) => i + 1));
    expect(new Set(revs).size).toBe(revs.length);
    expect(await psql(`select rev from public.homestead_action_revisions where profile_id='${p}'`)).toBe(String(revs.length));
  });

  it("slot reset: slot 2 with matching / stale revision; revision resets to 0 after slot-1 wipe", async () => {
    const owner = id(11), farm2 = id(112);
    await psql(`insert into public.profiles (id, display_name) values ('${farm2}', 'farm2')`);
    await psql(`select * from public.list_stackacres_save_slots_v2('${owner}')`);
    await psql(`update public.stackacres_save_slots set farm_profile_id='${farm2}' where owner_profile_id='${owner}' and slot_number=2`);
    await psql(`select public.bump_homestead_action_revision('${farm2}')`);
    expect(await psql(`select ok, farm_revision, was_reset from public.reset_stackacres_save_slot_if_unchanged('${owner}',2::smallint,0)`)).toBe("f|1|f");
    expect(await psql(`select count(*) from public.profiles where id='${farm2}'`)).toBe("1");
    expect(await psql(`select ok, farm_revision, was_reset from public.reset_stackacres_save_slot_if_unchanged('${owner}',2::smallint,1)`)).toBe("t|1|t");
    expect(await psql(`select count(*) from public.profiles where id='${farm2}'`)).toBe("0");
    // second reset on now-empty slot: ok, rev 0, not reset
    expect(await psql(`select ok, farm_revision, was_reset from public.reset_stackacres_save_slot_if_unchanged('${owner}',2::smallint,5)`)).toBe("t|0|f");
    // invalid slots
    expect(await tryPsql(`select * from public.reset_stackacres_save_slot_if_unchanged('${owner}',0::smallint,0)`)).toMatch(/Invalid save slot/);
    expect(await tryPsql(`select * from public.reset_stackacres_save_slot_if_unchanged('${owner}',4::smallint,0)`)).toMatch(/Invalid save slot/);
    // slot 1 wipe drops the revision counter back to 0 (non-monotonic across a reset)
    await psql(`select public.bump_homestead_action_revision('${owner}'); select public.bump_homestead_action_revision('${owner}')`);
    expect(await psql(`select ok, was_reset from public.reset_stackacres_save_slot_if_unchanged('${owner}',1::smallint,2)`)).toBe("t|t");
    console.log("slot1 revision after reset:", await psql(`select coalesce((select rev from public.homestead_action_revisions where profile_id='${owner}'),0)`));
  });

  it("slot reset: stale reset racing a landing swing never wipes a moved farm", async () => {
    const owner = id(13);
    await psql(`select * from public.list_stackacres_save_slots_v2('${owner}')`);
    await psql(`insert into public.homestead_wood_nodes (profile_id,node_id,hits_remaining,version) values ('${owner}','t',3,1)`);
    const [a, b] = await Promise.all([
      psql(`select ok from public.reset_stackacres_save_slot_if_unchanged('${owner}',1::smallint,0)`),
      psql(`select landed from public.chop_stackacres_wood_node('${owner}','t',1,2,null,1)`),
    ]);
    const nodes = await psql(`select count(*) from public.homestead_wood_nodes where profile_id='${owner}'`);
    const rev = await psql(`select coalesce((select rev from public.homestead_action_revisions where profile_id='${owner}'),0)`);
    console.log("race outcome", { a, b, nodes, rev });
    // Either order is legal, but never "reset ok AND swing landed AND node survives with rev 1".
    if (a === "t") expect(nodes === "0" || b === "t").toBe(true);
  });

  it("reset on a farm with no revision row still waits for a swing in flight and is refused", async () => {
    const owner = id(14);
    await psql(`select * from public.list_stackacres_save_slots_v2('${owner}')`);
    await psql(`insert into public.homestead_wood_nodes (profile_id,node_id,hits_remaining,version) values ('${owner}','t',3,1)`);
    const a = psql(`begin; select landed, revision from public.chop_stackacres_wood_node('${owner}','t',1,2,null,5); select pg_sleep(1.2); commit;`);
    await new Promise((r) => setTimeout(r, 400));
    const reset = await psql(`select ok, farm_revision, was_reset from public.reset_stackacres_save_slot_if_unchanged('${owner}',1::smallint,0)`);
    expect(await a).toContain("t|1");
    // Correct behaviour: the swing committed (rev 1) so the reset with expected=0 must be refused.
    expect(reset).toBe("f|1|f");
  });

  it("security: new functions are service_role only", async () => {
    const fns = [
      "save_farmer_wardrobe(uuid,bigint,jsonb)",
      "list_stackacres_save_slots_v2(uuid)",
      "reset_stackacres_save_slot_if_unchanged(uuid,smallint,bigint)",
      "chop_stackacres_wood_node(uuid,text,bigint,integer,timestamptz,integer)",
      "mine_stackacres_stone_node_for_profile(uuid,text,text,timestamptz)",
      "mine_stackacres_stone_node(text,text,timestamptz)",
    ];
    for (const fn of fns) {
      for (const role of ["anon", "authenticated"]) {
        const v = await psql(`select has_function_privilege('${role}','public.${fn}','execute')`);
        expect(`${fn} ${role} ${v}`).toBe(`${fn} ${role} f`);
      }
      expect(await psql(`select has_function_privilege('service_role','public.${fn}','execute')`)).toBe("t");
    }
  });
});
