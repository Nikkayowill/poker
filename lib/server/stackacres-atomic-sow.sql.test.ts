import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Real Postgres, opt-in like the other *.sql.test.ts files:
 *   STACKACRES_PG_CONTAINER=<running postgres:16 container> pnpm vitest run lib/server/stackacres-atomic-sow.sql.test.ts
 * Run one SQL suite at a time; each resets the public schema.
 *
 * The repo's own migrations lay down the revision counter and its helpers. The unit, seed and bed
 * tables are small stand-ins with the same constraints that matter here (a unique bed per profile, a
 * trigger that refuses with check_violation, the real seed-spend function body).
 */
const CONTAINER = process.env.STACKACRES_PG_CONTAINER;
const run = promisify(execFile);
const DIR = join(process.cwd(), "supabase/migrations");
const byName = (suffix: string) => {
  const file = readdirSync(DIR).filter((name) => name.endsWith(suffix)).sort().at(-1);
  if (!file) throw new Error(`No migration ending in ${suffix}`);
  return readFileSync(join(DIR, file), "utf8");
};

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

const P = "00000000-0000-0000-0000-0000000000a1";
const unit = (slot: number | null, extra = "") =>
  `'{"stake":5,"yield_quantity":2,"started_at":"2026-12-21T00:00:00Z","ready_at":"2026-12-22T00:00:00Z","grow_days":3,"days_grown":0,"settled_day":1,"watered_day":null,"soil_slot":${slot}${extra}}'::jsonb`;
const sow = (slot: number | null, enrich: number | null = null, extra = "") =>
  `select unit_id is not null, revision from public.sow_homestead_crop('${P}', 'carrot', ${unit(slot, extra)}, ${enrich === null ? "null" : enrich})`;

describe.skipIf(!CONTAINER)("atomic sow against real Postgres", () => {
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
      create table public.homestead_seed_stock (profile_id uuid not null references public.profiles(id) on delete cascade,
        crop text not null, quantity integer not null default 0 check (quantity >= 0), updated_at timestamptz not null default now(),
        primary key (profile_id, crop));
      create table public.homestead_soil_tiles (profile_id uuid not null references public.profiles(id) on delete cascade,
        tx integer not null, ty integer not null, tile_order integer not null, origin text not null default 'purchased',
        tier text not null default 'dirt', enriched boolean not null default false,
        primary key (profile_id, tile_order), unique (profile_id, tx, ty));
      create table public.homestead_units (
        id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.profiles(id) on delete cascade,
        stock text not null, status text not null default 'working', stake integer not null check (stake > 0),
        yield_quantity integer not null check (yield_quantity > 0), started_at timestamptz not null, ready_at timestamptz not null,
        last_fed_at timestamptz, last_watered_at timestamptz, grow_days integer, days_grown integer, settled_day integer, watered_day integer,
        permanent boolean not null default false, version bigint not null default 1, housed_in text, soil_slot integer);
      create unique index homestead_units_soil_slot_uniq on public.homestead_units (profile_id, soil_slot) where soil_slot is not null;
      create function public.refuse_stake_999() returns trigger language plpgsql as $$
        begin if new.stake = 999 then raise exception 'pen is full' using errcode = 'check_violation'; end if; return new; end $$;
      create trigger refuse_stake_999 before insert on public.homestead_units for each row execute function public.refuse_stake_999();
      insert into public.profiles (id, display_name) values ('${P}', 'sower');
    `);
    for (const suffix of [
      "_stackacres_action_revisions.sql",
      "_stackacres_crop_fields.sql",
      "_stackacres_wood_nodes.sql",
      "_stackacres_stone_nodes.sql",
      "_stackacres_wood_stone_inventory.sql",
      "_stackacres_save_slots.sql",
      "_stackacres_atomic_commits.sql",
      "_stackacres_atomic_hoe_sow.sql",
    ]) {
      await psql(byName(suffix));
    }
    // The shipped bed-placement function, lifted from its own migration.
    const order = byName("_stackacres_soil_order_lock.sql");
    const placeAt = order.indexOf("create or replace function public.place_homestead_soil_tile(");
    await psql(order.slice(placeAt, order.indexOf("$$;", placeAt) + 3));
    // The shipped seed-spend function, lifted from its own migration.
    const guarded = byName("_stackacres_guarded_seed_feed_spends.sql");
    const start = guarded.indexOf("create or replace function public.adjust_homestead_seed_stock(");
    await psql(guarded.slice(start, guarded.indexOf("$$;", start) + 3));
  });

  const reset = async (seeds: number) => {
    await psql(`delete from public.homestead_units; delete from public.homestead_seed_stock; delete from public.homestead_soil_tiles;
                delete from public.homestead_action_revisions;
                insert into public.homestead_seed_stock values ('${P}', 'carrot', ${seeds}, now());
                delete from public.homestead_crop_fields;
                insert into public.homestead_soil_tiles (profile_id, tx, ty, tile_order, enriched) values ('${P}', 90, 90, 7, true), ('${P}', 91, 91, 8, false)`);
  };
  const seeds = () => psql(`select quantity from public.homestead_seed_stock where profile_id = '${P}' and crop = 'carrot'`);
  const units = () => psql(`select count(*) from public.homestead_units where profile_id = '${P}'`);
  const rev = () => psql(`select coalesce((select rev from public.homestead_action_revisions where profile_id = '${P}'), 0)`);

  it("takes the seed, makes the unit, spends the bed's enrichment and bumps the revision together", async () => {
    await reset(3);
    expect(await psql(sow(7, 7))).toBe("t|1");
    expect(await seeds()).toBe("2");
    expect(await units()).toBe("1");
    expect(await psql(`select enriched from public.homestead_soil_tiles where profile_id = '${P}' and tile_order = 7`)).toBe("f");
  });

  it("with no seed, refuses with its own code and changes nothing", async () => {
    await reset(0);
    const out = await tryPsql(sow(7));
    expect(out).toContain("ST004");
    expect(await units()).toBe("0");
    expect(await rev()).toBe("0");
  });

  it("a bed already taken rolls the seed back: nothing is spent, so nothing needs refunding", async () => {
    await reset(2);
    expect(await psql(sow(7))).toBe("t|1");
    const out = await tryPsql(sow(7));
    expect(out).toContain("23505");
    expect(await seeds()).toBe("1");
    expect(await units()).toBe("1");
    expect(await rev()).toBe("1");
  });

  it("a unit trigger refusing is a real error, not read as 'no seed', and the seed stays", async () => {
    await reset(2);
    const out = await tryPsql(`select * from public.sow_homestead_crop('${P}', 'carrot', ${unit(7).replace('"stake":5', '"stake":999')}, null)`);
    expect(out).toMatch(/pen is full/);
    expect(out).not.toContain("ST004");
    expect(await seeds()).toBe("2");
    expect(await rev()).toBe("0");
  });

  it("five concurrent sows on different beds all land with revisions 1 to 5", async () => {
    await reset(5);
    const results = await Promise.all([1, 2, 3, 4, 5].map((slot) => psql(sow(slot))));
    expect(results.map((row) => Number(row.split("|")[1])).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
    expect(await seeds()).toBe("0");
    expect(await units()).toBe("5");
  });

  it("two concurrent sows on the same bed: one wins, the loser keeps its seed", async () => {
    await reset(2);
    const [a, b] = await Promise.all([tryPsql(sow(9)), tryPsql(sow(9))]);
    expect([a, b].filter((row) => row === "t|1")).toHaveLength(1);
    expect([a, b].filter((row) => row.includes("23505"))).toHaveLength(1);
    expect(await seeds()).toBe("1");
    expect(await units()).toBe("1");
    expect(await rev()).toBe("1");
  });

  const hoe = (tx: number, ty: number, meadow: boolean) =>
    `select tile->>'tx', tile->>'ty', revision from public.place_homestead_soil_tile_committed('${P}', ${tx}, ${ty}, 'dirt', ${meadow}, '2026-12-21T00:00:00Z')`;
  const cropFields = () => psql(`select count(*) from public.homestead_crop_fields where profile_id = '${P}'`);

  it("hoeing digs the bed and bumps the revision; wild ground also records the Crop Fields milestone", async () => {
    await reset(0);
    expect(await psql(hoe(1, 1, false))).toBe("1|1|1");
    expect(await cropFields()).toBe("0");
    expect(await psql(hoe(2, 1, true))).toBe("2|1|2");
    expect(await cropFields()).toBe("1");
    expect(await psql(`select unlocked_at from public.homestead_crop_fields where profile_id = '${P}'`)).toContain("2026-12-21 00:00:00");
  });

  it("a bed already there is refused with ST003 and changes nothing: no bump, no milestone", async () => {
    await reset(0);
    await psql(hoe(1, 1, false));
    const out = await tryPsql(hoe(1, 1, true));
    expect(out).toContain("ST003");
    expect(await rev()).toBe("1");
    expect(await cropFields()).toBe("0");
  });

  it("two hoes on the same square: one bed, one bump, the loser is refused", async () => {
    await reset(0);
    const [a, b] = await Promise.all([tryPsql(hoe(5, 5, false)), tryPsql(hoe(5, 5, false))]);
    expect([a, b].filter((row) => row === "5|5|1")).toHaveLength(1);
    expect([a, b].filter((row) => row.includes("ST003"))).toHaveLength(1);
    expect(await rev()).toBe("1");
    expect(await psql(`select count(*) from public.homestead_soil_tiles where tx = 5 and ty = 5`)).toBe("1");
  });

  it("six hoes at once on different squares each get their own bed and revisions 1 to 6", async () => {
    await reset(0);
    const results = await Promise.all([10, 11, 12, 13, 14, 15].map((x) => psql(hoe(x, 0, false))));
    expect(results.map((row) => Number(row.split("|")[2])).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(await psql(`select count(distinct tile_order) from public.homestead_soil_tiles where tx between 10 and 15`)).toBe("6");
  });

  it("is not callable by anon or authenticated", async () => {
    expect(await psql(`select has_function_privilege('anon', 'public.place_homestead_soil_tile_committed(uuid,integer,integer,text,boolean,timestamptz)', 'execute') or has_function_privilege('authenticated', 'public.place_homestead_soil_tile_committed(uuid,integer,integer,text,boolean,timestamptz)', 'execute')`)).toBe("f");
    for (const role of ["anon", "authenticated"]) {
      expect(await psql(`select has_function_privilege('${role}', 'public.sow_homestead_crop(uuid,text,jsonb,integer)', 'execute')`)).toBe("f");
    }
  });
});
