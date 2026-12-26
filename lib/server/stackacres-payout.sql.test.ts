import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Opt-in: set STACKACRES_PG_MIGRATED_CONTAINER to a running Postgres that has every migration applied
 * (the Supabase image). The function reaches into six real tables, so stand-ins would prove little.
 */
const CONTAINER = process.env.STACKACRES_PG_MIGRATED_CONTAINER;
const run = promisify(execFile);

async function psql(sql: string): Promise<string> {
  const child = run("docker", ["exec", "-i", CONTAINER!, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-F", "|", "-q"], {
    maxBuffer: 1 << 24,
  });
  child.child.stdin!.end(sql);
  return (await child).stdout.trim();
}

async function newFarm() {
  const farm = randomUUID();
  const generation = randomUUID();
  const session = randomUUID();
  await psql(`
    insert into player_sessions (token, display_name) values ('${session}', 'T');
    insert into profiles (id, session_token, display_name, initials) values ('${farm}', '${session}', 'T', 'T');
    insert into stackacres_save_slots (owner_profile_id, slot_number, farm_profile_id, generation, farm_cleared)
      values ('${farm}', 1, '${farm}', '${generation}', false);
  `);
  const record = async (source: object, gross: number, fee = 0, save = generation) =>
    JSON.parse(
      await psql(`select record_stackacres_payout('${farm}', '${save}', 'test', '${JSON.stringify(source)}', ${gross}, '2026-12-25', ${fee})`),
    ) as { kind: string; receipt?: { gross: number; net: number } };
  const value = (sql: string) => psql(sql.replaceAll("$farm", `'${farm}'`));
  return { farm, generation, record, value };
}

const NOW = "2026-12-25T12:00:00Z";

describe.skipIf(!CONTAINER)("record_stackacres_payout on real Postgres", () => {
  // The bare image has no Realtime service, which the farm revision trigger publishes to.
  beforeAll(async () => {
    await psql(`do $$ begin
      if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then
        create schema if not exists realtime;
        create function realtime.send(jsonb, text, text, boolean) returns void language sql as '';
        grant usage on schema realtime to postgres;
      end if;
    end $$`).catch(() => undefined);
  });

  it("empties each till once when two calls race", async () => {
    const { record, value } = await newFarm();
    await value(`
      insert into homestead_lounge (profile_id, till_takings, till_since, till_opened_at) values ($farm, 90, now(), now());
      insert into empire_grocery (profile_id, staff, layout, till_takings, till_wages, till_since, till_opened_at, loan_owed)
        values ($farm, '{ana}', '[]', 90, 0, now(), now(), 100);
      insert into homestead_bakery (profile_id, seed, layout, menu, shift, till_takings, till_opened_at)
        values ($farm, 2, '[]', '{}', '{"venue":"bakery"}', 90, 0);
      insert into homestead_restaurant (profile_id, seed, layout, menu, shift, till_takings, till_opened_at)
        values ($farm, 1, '[]', '{}', '{}', 90, 0);
    `);
    const till = { stock: {}, till_takings: 0, till_since: NOW, till_opened_at: NOW, collected: 90, version: 1 };
    const rows = {
      lounge: till,
      grocery: { ...till, staff: ["ana"], layout: [], till_wages: 0, loan_owed: 80 },
      bakery: { seed: 2, layout: [], staff: [], menu: {}, fridge: {}, shift: { venue: "bakery" }, till_takings: 0, till_wages: 0, till_opened_at: 5, collected: 90, version: 1 },
      restaurant: { seed: 1, layout: [], staff: [], menu: {}, fridge: {}, shift: {}, till_takings: 0, till_wages: 0, till_opened_at: 5, collected: 90, version: 1 },
    };
    for (const [type, row] of Object.entries(rows)) {
      const source = { type, version: 0, row };
      const both = await Promise.all([record(source, 90), record(source, 90)]);
      expect(both.map((answer) => answer.kind).sort(), type).toEqual(["moved", "recorded"]);
    }
    expect(await value(`select till_takings, collected, version from homestead_lounge where profile_id = $farm`)).toBe("0|90|1");
    expect(await value(`select staff, loan_owed, version from empire_grocery where profile_id = $farm`)).toBe("{ana}|80|1");
    expect(await value(`select till_opened_at, collected, version from homestead_restaurant where profile_id = $farm`)).toBe("5|90|1");
    expect(await value(`select till_opened_at, collected, version from homestead_bakery where profile_id = $farm`)).toBe("5|90|1");
    expect(await value(`select count(*), sum(net) from stackacres_payout_receipts where profile_id = $farm`)).toBe("4|360");
  });

  it("allows only one venue to hire a worker at a time", async () => {
    const { value } = await newFarm();
    const hire = (table: string) => value(`insert into ${table} (profile_id, seed, layout, menu, shift, till_opened_at, staff)
      values ($farm, 1, '[]', '{}', '{}', 0, '[{"name":"ana","role":"cook"}]')`);
    const results = await Promise.allSettled([hire("homestead_bakery"), hire("homestead_restaurant")]);
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(value(`insert into empire_grocery (profile_id, staff, layout, till_since, till_opened_at)
      values ($farm, '{ana}', '[]', now(), now())`)).rejects.toThrow(/Worker already employed/);
  });

  it("sends the whole load of animals or none of it", async () => {
    const { record, value } = await newFarm();
    const [ready, young] = [randomUUID(), randomUUID()];
    await value(`insert into homestead_units (id, profile_id, stock, stake, yield_quantity, started_at, ready_at, version) values
      ('${ready}', $farm, 'pig', 1, 1, '2026-12-01', '2026-12-02', 1),
      ('${young}', $farm, 'pig', 1, 1, '2026-12-01', '2027-01-01', 1)`);
    const load = (...ids: string[]) => ({ type: "livestock", now: NOW, units: ids.map((id) => ({ id, version: 1 })) });
    expect((await record(load(ready, young), 50)).kind).toBe("moved");
    expect(await value(`select count(*) from homestead_units where profile_id = $farm`)).toBe("2");
    expect((await record(load(ready), 50, 20)).receipt).toMatchObject({ gross: 50, net: 30 });
    expect((await record(load(ready), 50, 20)).kind).toBe("moved");
    expect(await value(`select count(*) from homestead_units where profile_id = $farm`)).toBe("1");
  });

  it("opens a vat or cellar batch once, and only when it is ready", async () => {
    const { record, value } = await newFarm();
    const [machine, manifest] = [randomUUID(), randomUUID()];
    await value(`
      insert into homestead_machines (id, profile_id, kind) values ('${machine}', $farm, 'vat');
      insert into homestead_vat_manifests (id, profile_id, machine_id, item, quantity, base_gold_value, sealed_at, ready_at, version)
        values ('${manifest}', $farm, '${machine}', 'cheese', 1, 40, '2026-12-01', '2026-12-02', 1);
    `);
    const source = { type: "aging", id: manifest, version: 1 };
    expect((await record({ ...source, now: "2026-12-01T12:00:00Z" }, 40)).kind).toBe("moved");
    expect((await record({ ...source, now: NOW }, 40)).kind).toBe("recorded");
    expect((await record({ ...source, now: NOW }, 40)).kind).toBe("moved");
  });

  it("sends a bus off once, with its Influence", async () => {
    const { record, value } = await newFarm();
    await value(`insert into homestead_supply_bus (profile_id, cycle, manifest) values ($farm, 3, '[]')`);
    const source = { type: "bus", cycle: 3, version: 1, status: "full", influence: 15 };
    expect((await record({ ...source, version: 2 }, 7)).kind).toBe("moved");
    const both = await Promise.all([record(source, 7), record(source, 7)]);
    expect(both.map((answer) => answer.kind).sort()).toEqual(["moved", "recorded"]);
    expect(await value(`select status, paid from homestead_supply_bus where profile_id = $farm`)).toBe("full|7");
    expect(await value(`select influence from homestead_town_influence where profile_id = $farm`)).toBe("15");
    expect(await value(`select count(*), sum(net) from stackacres_payout_receipts where profile_id = $farm`)).toBe("1|7");
  });

  it("claims a Farm Board line once, and never one the grants ledger already holds", async () => {
    const { farm, record, value } = await newFarm();
    await value(`insert into homestead_farm_board (profile_id, period_kind, period_start, board) values ($farm, 'daily', '2026-12-25', '{}')`);
    const source = { type: "board", period_kind: "daily", period_start: "2026-12-25", version: 1, board: { paid: ["a"] }, code: "a", influence: 4 };
    const both = await Promise.all([record(source, 20), record(source, 20)]);
    expect(both.map((answer) => answer.kind).sort()).toEqual(["moved", "recorded"]);
    expect(await value(`select idempotency_key, gold_amount, influence_amount from homestead_farm_board_grants where profile_id = $farm`))
      .toBe(`farm_board:a:${farm}:2026-12-25|20|4`);
    expect((await record({ ...source, version: 2 }, 20)).kind).toBe("moved");
    expect(await value(`select influence from homestead_town_influence where profile_id = $farm`)).toBe("4");
    expect(await value(`select count(*), sum(net) from stackacres_payout_receipts where profile_id = $farm`)).toBe("1|20");
  });

  it("fills a contract in one step, and not at all when short or replaced", async () => {
    const { record, value } = await newFarm();
    const contract = randomUUID();
    await value(`
      insert into homestead_contracts (id, profile_id, item, quantity, gold_reward, influence_reward)
        values ('${contract}', $farm, 'flour', 3, 100, 7);
      insert into homestead_processing_inventory (profile_id, item, quantity) values ($farm, 'flour', 2);
    `);
    const source = { type: "contract", id: contract };
    expect((await record(source, 100)).kind).toBe("short");
    await value(`update homestead_processing_inventory set quantity = 4 where profile_id = $farm`);
    expect((await record(source, 100, 0, randomUUID())).kind).toBe("stale");
    expect((await record(source, 100)).kind).toBe("recorded");
    expect((await record(source, 100)).kind).toBe("moved");
    expect(await value(`select status from homestead_contracts where profile_id = $farm`)).toBe("fulfilled");
    expect(await value(`select quantity from homestead_processing_inventory where profile_id = $farm`)).toBe("1");
    expect(await value(`select influence from homestead_town_influence where profile_id = $farm`)).toBe("7");
    expect(await value(`select count(*) from stackacres_payout_receipts where profile_id = $farm`)).toBe("1");

    // A reset cannot erase an obligation, even if the route's recovery raced it.
    await expect(value(`select was_reset from delete_stackacres_save($farm, 1::smallint,
      (select generation from stackacres_save_slots where owner_profile_id = $farm),
      (select rev from homestead_action_revisions where profile_id = $farm))`)).rejects.toThrow("Farm payments are still waiting");
    expect(await value(`select count(*) from stackacres_payout_receipts where profile_id = $farm and paid_at is null`)).toBe("1");
    await value(`update stackacres_payout_receipts set paid_at = now() where profile_id = $farm`);
    // Paid receipts may be cleared with their farm.
    expect(await value(`select was_reset from delete_stackacres_save($farm, 1::smallint,
      (select generation from stackacres_save_slots where owner_profile_id = $farm),
      (select rev from homestead_action_revisions where profile_id = $farm))`)).toBe("t");
    expect(await value(`select count(*) from stackacres_payout_receipts where profile_id = $farm`)).toBe("0");
  });

  it.each([1, 2, 3])("preserves all unpaid receipts before resetting slot %i", async (slot) => {
    const { farm: owner, value } = await newFarm();
    const generation = await value(`select generation from list_stackacres_save_slots_v3($farm) where slot_number = ${slot}`);
    const farm = slot === 1 ? owner : await value(`select open_stackacres_save($farm, ${slot}::smallint, '${generation}', 'Receipt farm')`);
    await psql(`select lock_homestead_revision('${farm}')`);
    const reset = `select was_reset from delete_stackacres_save('${owner}', ${slot}::smallint, '${generation}', 0)`;
    // More than one recovery page, including zero-net obligations.
    await psql(`insert into stackacres_payout_receipts (profile_id, kind, gross, net)
      select '${farm}', 'test', 2, case when i = 501 then 0 else 2 end from generate_series(1,501) i`);
    await expect(psql(reset)).rejects.toThrow("Farm payments are still waiting");
    expect(await psql(`select count(*) from stackacres_payout_receipts where profile_id = '${farm}'`)).toBe("501");
    await psql(`update stackacres_payout_receipts set paid_at = now() where profile_id = '${farm}'`);
    await psql(`insert into stackacres_sale_receipts (profile_id, key, buyer, item, quantity, gross, net)
      select '${farm}', 'sale-' || i, 'general-store', 'carrot', 1, 5, 5 from generate_series(1,501) i`);
    await expect(psql(reset)).rejects.toThrow("Farm payments are still waiting");
    expect(await psql(`select count(*) from stackacres_sale_receipts where profile_id = '${farm}'`)).toBe("501");
    await psql(`update stackacres_sale_receipts set paid_at = now() where profile_id = '${farm}'`);
    expect(await psql(reset)).toBe("t");
    expect(await psql(`select count(*) from profiles where id = '${owner}'`)).toBe("1");
  });

  it("moves goods onto the bus and out of the barn together, or not at all", async () => {
    const { farm, generation, value } = await newFarm();
    await value(`
      insert into homestead_supply_bus (profile_id, cycle, manifest) values ($farm, 3, '[]');
      insert into homestead_processing_inventory (profile_id, item, quantity) values ($farm, 'radish', 10);
    `);
    const load = (quantity: number, version: number, save = generation) =>
      psql(`select load_stackacres_supply_bus('${farm}', '${save}', 3, 'radish', ${quantity}, ${version})`);
    const state = () =>
      value(`select i.quantity, b.loaded ->> 'radish', b.version from homestead_processing_inventory i
        join homestead_supply_bus b using (profile_id) where i.profile_id = $farm and i.item = 'radish'`);

    expect(await load(11, 1)).toBe("short");
    expect(await load(2, 1, randomUUID())).toBe("stale");
    expect(await state()).toBe("10||1");
    expect((await Promise.all([load(3, 1), load(3, 1)])).sort()).toEqual(["loaded", "moved"]);
    expect(await state()).toBe("7|3|2");

    // The bus write failing after the barn was debited puts the goods back.
    await psql(`
      create function fail_bus_write() returns trigger language plpgsql as $$ begin raise exception 'bus write failed'; end $$;
      create trigger fail_bus_write before update on homestead_supply_bus for each row execute function fail_bus_write();
    `);
    try {
      await expect(load(2, 2)).rejects.toThrow("bus write failed");
    } finally {
      await psql(`drop trigger fail_bus_write on homestead_supply_bus; drop function fail_bus_write()`);
    }
    expect(await state()).toBe("7|3|2");
    expect(await load(2, 2)).toBe("loaded");
    expect(await state()).toBe("5|5|3");
  });

  it("keeps an unpaid receipt and pays it once when two payers reach it together", async () => {
    const { farm, record, value } = await newFarm();
    await value(`insert into homestead_supply_bus (profile_id, cycle, manifest) values ($farm, 3, '[]')`);
    await record({ type: "bus", cycle: 3, version: 1, status: "short", influence: 0 }, 7);
    const id = await value(`select id from stackacres_payout_receipts where profile_id = $farm and paid_at is null`);
    const before = Number(await value(`select gold_balance from profiles where id = $farm`));
    const credit = `select success, already_applied from credit_gold_by_profile_ledgered('${farm}', 7, 'stackacres-payout:${id}', 'test')`;

    // The second payer checks the ledger while the first has not committed, so only the unique index can stop it.
    const first = psql(`set role service_role; begin; ${credit}; select pg_sleep(2); commit;`);
    await new Promise((resolve) => setTimeout(resolve, 700));
    await expect(psql(`set role service_role; ${credit}`)).rejects.toThrow("gold_ledger_correlation_kind_idx");
    await first;

    expect(await psql(`set role service_role; ${credit}`)).toBe("t|t");
    await psql(`set role service_role; update stackacres_payout_receipts set paid_at = now() where id = '${id}'`);
    expect(Number(await value(`select gold_balance from profiles where id = $farm`))).toBe(before + 7);
    expect(await value(`select count(*) from gold_ledger where correlation_id = 'stackacres-payout:${id}'`)).toBe("1");
  });
});
