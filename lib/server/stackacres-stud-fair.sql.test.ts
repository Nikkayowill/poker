import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Opt-in: set STACKACRES_PG_CONTAINER to a running postgres:16. Run one SQL suite at a time; each resets the
 * public schema.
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
  const child = run("docker", ["exec", "-i", CONTAINER!, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-F", "|", "-q"], { maxBuffer: 1 << 24 });
  child.child.stdin!.end(sql);
  return (await child).stdout.trim();
}
const tryPsql = (sql: string) => psql(sql).catch((error: { stderr?: string }) => `ERROR ${error.stderr ?? String(error)}`);

const P = "00000000-0000-0000-0000-0000000000a1";
const EWE = "00000000-0000-0000-0000-0000000000e1";
const STUD = "00000000-5747-4000-8000-000000000001";
const crop = (housed: string) =>
  `insert into public.homestead_units (profile_id, stock, yield_quantity, started_at, ready_at, housed_in)
   values ('${P}', 'carrot', 2, now(), now(), ${housed});`;

describe.skipIf(!CONTAINER)("the stud, the fair and the Greenhouse cap against real Postgres", () => {
  beforeAll(async () => {
    await psql(`
      drop schema public cascade; create schema public;
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      end $$;
      create table public.profiles (id uuid primary key);
      create table public.homestead_units (id uuid primary key default gen_random_uuid(), profile_id uuid not null, stock text not null,
        stake numeric, status text default 'working', yield_quantity integer not null, started_at timestamptz, ready_at timestamptz,
        last_fed_at timestamptz, permanent boolean default true, housed_in text);
      create table public.homestead_capacity (profile_id uuid, stock text, extra_slots integer);
      create table public.homestead_machines (profile_id uuid, kind text);
    `);
    await psql(byName("_stackacres_herd_book.sql"));
    await psql(byName("_stackacres_stud_fair_greenhouse.sql"));
    await psql(byName("_stackacres_age_by_batches.sql"));
    await psql(`
      create trigger shape before insert on public.homestead_units
        for each row execute function public.homestead_units_enforce_stock_shape();
      insert into public.profiles values ('${P}');
      insert into public.homestead_units (id, profile_id, stock, yield_quantity) values ('${EWE}', '${P}', 'pig', 4);
      select public.keep_homestead_herd('${P}', 100, '[{"unit_id":"${EWE}","age":14,"giving":1,"hardy":0,"gentle":0,"coat":"pp"}]');
    `);
  }, 60_000);

  it("holds the Greenhouse to six beds", async () => {
    for (let i = 0; i < 6; i += 1) await psql(crop("'greenhouse'"));
    expect(await tryPsql(crop("'greenhouse'"))).toContain("Greenhouse full");
    expect(await tryPsql(crop("null"))).toBe("");
  }, 60_000);

  it("pairs one animal with a visiting sire, once a year, and the young one is welcomed", async () => {
    const pair = () => psql(`select public.pair_homestead_stud('${P}', '${EWE}', '${STUD}', 14, 7);`);
    expect(await pair()).toBe("t");
    expect(await pair()).toBe("f");
    expect(await psql(`update public.homestead_herd_clock set days = 14;
      select public.welcome_homestead_young('${P}', '${EWE}', '00000000-0000-0000-0000-0000000000c1', 170, 4, now(), now(), 1::smallint, 1::smallint, 1::smallint, 'pr');`)).toBe("t");
    expect(await psql(`select parent_a, parent_b, generation from public.homestead_herd_book where unit_id = '00000000-0000-0000-0000-0000000000c1';`))
      .toBe(`${EWE}|${STUD}|2`);
  }, 60_000);

  it("takes one fair entry of a kind a season and reads it back with the book", async () => {
    const enter = (season: number) => psql(`select public.enter_homestead_fair('${P}', ${season}, 'pig', '${EWE}', 'Ada', 2, 60);`);
    expect(await enter(7)).toBe("t");
    expect(await enter(7)).toBe("f");
    expect(await enter(8)).toBe("t");
    const herd = JSON.parse(await psql(`select public.read_homestead_herd('${P}');`)) as { ribbons: { season: number; place: number }[] };
    expect(herd.ribbons.map((ribbon) => [ribbon.season, ribbon.place])).toEqual([[8, 2], [7, 2]]);
  }, 60_000);

  it("counts a batch for each animal named, on its own farm only, and not for one that has left", async () => {
    const batches = () => psql(`select batches from public.homestead_herd_book where unit_id = '${EWE}';`);
    const count = (profile: string) => psql(`select public.count_homestead_batches('${profile}', array['${EWE}', '${STUD}']::uuid[]);`);
    expect(await batches()).toBe("0");
    await count(P);
    await count(P);
    expect(await batches()).toBe("2");
    await count("00000000-0000-0000-0000-0000000000b2");
    await psql(`update public.homestead_herd_book set left_on = 1 where unit_id = '${EWE}';`);
    await count(P);
    expect(await batches()).toBe("2");
    await psql(`update public.homestead_herd_book set left_on = null where unit_id = '${EWE}';`);
    const herd = JSON.parse(await psql(`select public.read_homestead_herd('${P}');`)) as { animals: { unit_id: string; batches: number }[] };
    expect(herd.animals.find((animal) => animal.unit_id === EWE)?.batches).toBe(2);
  }, 60_000);

  it("answers each coat the farm has had once, those gone included", async () => {
    await psql(`update public.homestead_herd_book set left_on = 90 where unit_id = '${EWE}';`);
    const herd = JSON.parse(await psql(`select public.read_homestead_herd('${P}');`)) as { coats: { stock: string; coat: string }[] };
    expect(herd.coats).toEqual([{ stock: "pig", coat: "pp" }, { stock: "pig", coat: "pr" }]);
  }, 60_000);

  it("lets no browser role call the new functions", async () => {
    expect(await psql(`select has_function_privilege('anon', 'public.pair_homestead_stud(uuid,uuid,uuid,integer,bigint)', 'execute'),
      has_function_privilege('authenticated', 'public.enter_homestead_fair(uuid,bigint,text,uuid,text,integer,integer)', 'execute'),
      has_function_privilege('authenticated', 'public.count_homestead_batches(uuid,uuid[])', 'execute'),
      has_function_privilege('service_role', 'public.count_homestead_batches(uuid,uuid[])', 'execute');`)).toBe("f|f|f|t");
  });
});
