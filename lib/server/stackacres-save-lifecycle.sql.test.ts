import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

/**
 * The three farm saves and the Gold ledger on the migrated schema. Opt-in: set STACKACRES_PG_MIGRATED_CONTAINER
 * (see docs/stackacres-recovery-testing.md). Every test makes its own accounts.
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

/** What the title screen reads. It also remakes the row of a deleted farm 2 or 3, which went with its profile. */
const list = (owner: string) => psql(`select * from list_stackacres_save_slots_v3('${owner}')`);

async function newPlayer(gold = 1000) {
  const id = randomUUID();
  const session = randomUUID();
  await psql(`
    insert into player_sessions (token, display_name) values ('${session}', 'T');
    insert into profiles (id, session_token, display_name, initials, gold_balance) values ('${id}', '${session}', 'T', 'T', ${gold});
  `);
  await list(id);
  return id;
}

const generationOf = (owner: string, slot: number) =>
  psql(`select generation from stackacres_save_slots where owner_profile_id = '${owner}' and slot_number = ${slot}`);
/** A new farm is opened with a name; one that exists is opened with null. */
const open = async (owner: string, slot: number, name: string | null) =>
  psql(`select open_stackacres_save('${owner}', ${slot}::smallint, '${await generationOf(owner, slot)}', ${name ? `'${name}'` : "null"})`);
/** A little of several kinds of progress. */
const furnish = (farm: string, feed: number) =>
  psql(`
    insert into homestead_feed (profile_id, servings) values ('${farm}', ${feed});
    insert into homestead_processing_inventory (profile_id, item, quantity) values ('${farm}', 'wheat', ${feed});
    insert into empire_buildings (profile_id, kind, area, tx, ty, w, h) values ('${farm}', 'woodshed', 'homestead', 3, 3, 2, 2);
    insert into homestead_house (profile_id, layout, version) values ('${farm}', '[]', 1);
  `);
const holdings = (farm: string) =>
  psql(`select
    (select coalesce(sum(servings), 0) from homestead_feed where profile_id = '${farm}'),
    (select coalesce(sum(quantity), 0) from homestead_processing_inventory where profile_id = '${farm}'),
    (select count(*) from empire_buildings where profile_id = '${farm}'),
    (select count(*) from homestead_house where profile_id = '${farm}')`);
const gold = (id: string) => psql(`select gold_balance from profiles where id = '${id}'`);
const remove = async (owner: string, slot: number) =>
  psql(`select ok, was_reset from delete_stackacres_save('${owner}', ${slot}::smallint, '${await generationOf(owner, slot)}', 0)`);

describe.skipIf(!CONTAINER)("the three farm saves on real Postgres", () => {
  it("keeps binoculars on just the farm that bought them", async () => {
    const owner = await newPlayer();
    const first = await open(owner, 1, null);
    const second = await open(owner, 2, "Two");
    const pairs = (farm: string) => psql(`select count(*) from homestead_equipment where profile_id = '${farm}' and kind = 'binoculars'`);
    expect(await pairs(first)).toBe("0");
    await psql(`insert into homestead_equipment (profile_id, kind) values ('${first}', 'binoculars')`);
    expect(await pairs(await open(owner, 1, null))).toBe("1");
    expect(await pairs(second)).toBe("0");
  });

  it("deleting one farm leaves the others and the player's Gold alone, and its replacement starts empty", async () => {
    const owner = await newPlayer();
    // Farm 1 exists from the start, under the account's own id.
    const first = await open(owner, 1, null);
    const second = await open(owner, 2, "Two");
    const third = await open(owner, 3, "Three");
    expect(first).toBe(owner);
    expect(new Set([first, second, third]).size).toBe(3);
    await furnish(first, 11);
    await furnish(second, 22);
    await furnish(third, 33);

    const oldSecond = await generationOf(owner, 2);
    expect(await remove(owner, 2)).toBe("t|t");
    await list(owner);
    expect(await holdings(first)).toBe("11|11|1|1");
    expect(await holdings(second)).toBe("0|0|0|0");
    expect(await holdings(third)).toBe("33|33|1|1");
    expect(await gold(owner)).toBe("1000");
    expect(await generationOf(owner, 2)).not.toBe(oldSecond);
    // A tab still holding the deleted save can neither reopen it nor claim an action on it.
    expect(await psql(`select open_stackacres_save('${owner}', 2::smallint, '${oldSecond}', null) is null`)).toBe("t");
    expect(await psql(`select claim_stackacres_save_action('${second}', '${oldSecond}', 'k', 'buy-feed')->>'kind'`)).toBe("stale");
    const replacement = await open(owner, 2, "Again");
    expect(replacement).not.toBe(second);
    expect(await holdings(replacement)).toBe("0|0|0|0");

    // Farm 1 shares the account's own id, so it is emptied row by row instead of by deleting a profile.
    expect(await remove(owner, 1)).toBe("t|t");
    expect(await holdings(first)).toBe("0|0|0|0");
    expect(await holdings(third)).toBe("33|33|1|1");
    expect(await gold(owner)).toBe("1000");
  });

  it("never deletes another account's farm", async () => {
    const owner = await newPlayer();
    const other = await newPlayer();
    const farm = await open(owner, 2, "Mine");
    await furnish(farm, 5);
    expect(await psql(`select ok, was_reset from delete_stackacres_save('${other}', 2::smallint, '${await generationOf(owner, 2)}', 0)`)).toBe("f|f");
    expect(await holdings(farm)).toBe("5|5|1|1");
  });

  /**
   * Farm 1 is emptied by table name. A farm table named any other way, or an `empire_` table the delete function
   * doesn't list, would carry the old farm's rows into the new one.
   */
  it("has no farm table a Farm 1 delete would miss", async () => {
    const missed = await psql(`
      select c.table_name from information_schema.columns c
      join information_schema.tables t using (table_schema, table_name)
      where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.column_name = 'profile_id'
        and c.table_name like 'empire\\_%'
        and position('delete from public.' || c.table_name in pg_get_functiondef('public.delete_stackacres_save'::regproc)) = 0
    `);
    expect(missed).toBe("");
    // A farm table under another prefix would be skipped too. `farm_starts` counts an account's new farms on purpose.
    const misnamed = await psql(`
      select string_agg(distinct conrelid::regclass::text, ',') from pg_constraint
      where contype = 'f' and confrelid = 'public.profiles'::regclass
        and conrelid::regclass::text !~ '^(homestead|stackacres|empire)_' and conrelid::regclass::text ~ 'farm|acre'
    `);
    expect(misnamed).toBe("farm_starts");
  });
});

describe.skipIf(!CONTAINER)("the Gold ledger behind farm purchases on real Postgres", () => {
  const spend = (id: string, amount: number, key: string) =>
    psql(`select success, already_applied from spend_gold_by_profile_ledgered('${id}', ${amount}, '${key}', 'stackacres_test')`);
  const credit = (id: string, amount: number, key: string) =>
    psql(`select success, already_applied from credit_gold_by_profile_ledgered('${id}', ${amount}, '${key}', 'stackacres_test')`);
  const orphans = (id: string) => psql(`select count(*) from find_orphaned_gold_debits(0) where profile_id = '${id}'`);

  it("charges one purchase once, however many requests carry it", async () => {
    const id = await newPlayer(100);
    const key = randomUUID();
    await Promise.allSettled([spend(id, 60, key), spend(id, 60, key), spend(id, 60, key)]);
    expect(await gold(id)).toBe("40");
    expect(await spend(id, 60, key)).toBe("t|t");
    expect(await gold(id)).toBe("40");
  });

  it("never lets two purchases at once take more Gold than there is", async () => {
    const id = await newPlayer(100);
    const results = await Promise.all([spend(id, 70, randomUUID()), spend(id, 70, randomUUID())]);
    expect(results.sort()).toEqual(["f|f", "t|f"]);
    expect(await gold(id)).toBe("30");
  });

  it("leaves a confirmed purchase out of the nightly refund, and refunds a stranded one once", async () => {
    const id = await newPlayer(100);
    const kept = randomUUID();
    const stranded = randomUUID();
    await spend(id, 10, kept);
    await psql(`select confirm_gold_debit_ledgered('${kept}')`);
    await spend(id, 25, stranded);
    expect(await orphans(id)).toBe("1");
    await credit(id, 25, stranded);
    expect(await credit(id, 25, stranded)).toBe("t|t");
    expect(await gold(id)).toBe("90");
    expect(await orphans(id)).toBe("0");
  });
});

describe.skipIf(!CONTAINER)("shelving a harvest on real Postgres", () => {
  const wheat = (farm: string) => psql(`select coalesce(sum(quantity), 0) from homestead_processing_inventory where profile_id = '${farm}' and item = 'wheat'`);
  const shelve = (farm: string, key: string) =>
    psql(`select credit_homestead_harvest_once('${farm}', '[{"item":"wheat","quantity":3}]', '${key}')`);

  it("shelves one credit once however many tries carry its key, and answers the same revision", async () => {
    const farm = await newPlayer();
    const tries = await Promise.all(Array.from({ length: 6 }, () => shelve(farm, "retry-key-1")));
    expect(new Set(tries).size).toBe(1);
    expect(await wheat(farm)).toBe("3");
    expect(await shelve(farm, "retry-key-2")).not.toBe(tries[0]);
    expect(await wheat(farm)).toBe("6");
  });

  it("shelves nothing and keeps no key when a line is invalid, and forgets keys a day old", async () => {
    const farm = await newPlayer();
    await expect(psql(`select credit_homestead_harvest_once('${farm}', '[{"item":"wheat","quantity":0}]', 'retry-key-3')`)).rejects.toThrow();
    expect(await psql(`select count(*) from homestead_credit_keys where profile_id = '${farm}'`)).toBe("0");
    await shelve(farm, "retry-key-4");
    await psql(`update homestead_credit_keys set created_at = now() - interval '2 days' where profile_id = '${farm}'`);
    await shelve(farm, "retry-key-5");
    expect(await psql(`select string_agg(key, ',') from homestead_credit_keys where profile_id = '${farm}'`)).toBe("retry-key-5");
  });
});

describe.skipIf(!CONTAINER)("a whole harvest in one transaction on real Postgres", () => {
  const wheat = (farm: string, item = "wheat") => psql(`select coalesce(sum(quantity), 0) from homestead_processing_inventory where profile_id = '${farm}' and item = '${item}'`);
  const NOW = "2026-12-30T12:00:00Z";
  async function unit(farm: string, stock: string, readyAt: string, permanent = false) {
    const id = randomUUID();
    await psql(`insert into homestead_units (id, profile_id, stock, stake, yield_quantity, started_at, ready_at, permanent)
      values ('${id}', '${farm}', '${stock}', 1, 2, '2026-12-01T00:00:00Z', '${readyAt}', ${permanent})`);
    return id;
  }
  const row = (id: string) => psql(`select status, version, muck_fee, ready_at at time zone 'utc' from homestead_units where id = '${id}'`);
  const line = (id: string, mode: string, more: Record<string, unknown> = {}) =>
    ({ id, version: 1, livestock: false, mode, credits: [{ item: "wheat", quantity: 2 }], ...more });
  const harvest = (farm: string, units: unknown[], key: string) =>
    psql(`select harvest_homestead_units('${farm}', '${NOW}', '${JSON.stringify(units)}'::jsonb, '${key}')`).then((answer) => JSON.parse(answer) as { settled: string[]; revision: number });

  it("settles each unit its own way and shelves what they yield, once however often it is tried", async () => {
    const farm = await newPlayer();
    const [gone, kept, dirty] = [await unit(farm, "wheat", NOW), await unit(farm, "wheat", NOW, true), await unit(farm, "wheat", NOW)];
    const units = [
      line(gone, "remove"),
      line(kept, "restart", { ready_at: "2027-01-02T12:00:00Z", last_watered_at: null, crop: { grow_days: 3, days_grown: 0, settled_day: 9, watered_day: null } }),
      line(dirty, "muck", { muck_fee: 5 }),
    ];
    const tries = await Promise.all(Array.from({ length: 4 }, () => harvest(farm, units, "harvest-key-1")));
    expect(new Set(tries.map((answer) => JSON.stringify(answer))).size).toBe(1);
    expect(tries[0].settled.sort()).toEqual([gone, kept, dirty].sort());
    expect(await wheat(farm)).toBe("6");
    expect(await row(gone)).toBe("");
    expect(await row(kept)).toBe("working|2||2027-01-02 12:00:00");
    expect(await row(dirty)).toBe("mucked|2|5|2026-12-30 12:00:00");
    expect(await psql(`select grow_days, days_grown, settled_day, watered_day is null from homestead_units where id = '${kept}'`)).toBe("3|0|9|t");
  });

  it("leaves alone a unit that changed since it was read, another farm's unit and an animal not yet due, and shelves nothing for them", async () => {
    const [farm, other] = [await newPlayer(), await newPlayer()];
    const [stale, theirs, early, fine] = [await unit(farm, "wheat", NOW), await unit(other, "wheat", NOW), await unit(farm, "hen", "2026-12-30T13:00:00Z", true), await unit(farm, "wheat", NOW)];
    await psql(`update homestead_units set version = 2 where id = '${stale}'`);
    const answer = await harvest(farm, [
      line(stale, "remove"),
      line(theirs, "remove"),
      line(early, "restart", { livestock: true, ready_at: "2026-12-31T13:00:00Z", credits: [{ item: "eggs", quantity: 2 }] }),
      line(fine, "remove"),
    ], "harvest-key-2");
    expect(answer.settled).toEqual([fine]);
    expect([await wheat(farm), await wheat(farm, "eggs"), await wheat(other)]).toEqual(["2", "0", "0"]);
    expect(await row(theirs)).toContain("working|1");
    expect(await row(early)).toContain("working|1");
  });

  it("settles nothing when a line is invalid", async () => {
    const farm = await newPlayer();
    const [first, second] = [await unit(farm, "wheat", NOW), await unit(farm, "wheat", NOW)];
    await expect(harvest(farm, [line(first, "remove"), line(second, "remove", { credits: [{ item: "wheat", quantity: 0 }] })], "harvest-key-3")).rejects.toThrow();
    expect(await wheat(farm)).toBe("0");
    expect([await row(first), await row(second)].every((found) => found.startsWith("working|1"))).toBe(true);
  });
});

describe.skipIf(!CONTAINER)("collecting a machine in one transaction on real Postgres", () => {
  const NOW = "2026-12-30T12:00:00Z";
  const flour = (farm: string) => psql(`select coalesce(sum(quantity), 0) from homestead_processing_inventory where profile_id = '${farm}' and item = 'flour'`);
  async function mill(farm: string, readyAt: string) {
    const id = randomUUID();
    await psql(`insert into homestead_machines (id, profile_id, kind, status, started_at, ready_at, recipe_id, units_processing)
      values ('${id}', '${farm}', 'mill', 'working', '2026-12-30T10:00:00Z', '${readyAt}', 'flour', 3)`);
    return id;
  }
  const collect = (farm: string, machine: string, version: number, key: string) =>
    psql(`select collect_homestead_machine('${farm}', '${machine}', ${version}, '${NOW}', 'flour', '${key}')`).then((answer) => JSON.parse(answer) as { settled: boolean; quantity?: number });
  const state = (machine: string) => psql(`select status, version, units_processing, recipe_id is null from homestead_machines where id = '${machine}'`);

  it("empties the machine and shelves what its row made, once however often it is tried", async () => {
    const farm = await newPlayer();
    const machine = await mill(farm, NOW);
    const tries = await Promise.all(Array.from({ length: 4 }, () => collect(farm, machine, 1, "machine-key-1")));
    expect(tries.every((answer) => answer.settled && answer.quantity === 3)).toBe(true);
    expect(await flour(farm)).toBe("3");
    expect(await state(machine)).toBe("idle|2|0|t");
    // A second collect of the same row under a new key finds it moved.
    expect((await collect(farm, machine, 1, "machine-key-2")).settled).toBe(false);
    expect(await flour(farm)).toBe("3");
  });

  it("leaves alone a machine still running, one that changed, and another farm's", async () => {
    const [farm, other] = [await newPlayer(), await newPlayer()];
    const [running, theirs] = [await mill(farm, "2026-12-30T13:00:00Z"), await mill(other, NOW)];
    expect((await collect(farm, running, 1, "machine-key-3")).settled).toBe(false);
    expect((await collect(farm, theirs, 1, "machine-key-4")).settled).toBe(false);
    expect((await collect(other, theirs, 2, "machine-key-5")).settled).toBe(false);
    expect([await flour(farm), await flour(other)]).toEqual(["0", "0"]);
    expect([await state(running), await state(theirs)]).toEqual(["working|1|3|f", "working|1|3|f"]);
  });
});

describe.skipIf(!CONTAINER)("small farm actions in one transaction on real Postgres", () => {
  const NOW = "2026-12-30T12:00:00Z";
  const held = (farm: string, item: string) => psql(`select coalesce(sum(quantity), 0) from homestead_processing_inventory where profile_id = '${farm}' and item = '${item}'`);
  const sacks = (farm: string) => psql(`select coalesce(sum(servings), 0) from homestead_feed where profile_id = '${farm}'`);
  const give = (farm: string, item: string, quantity: number) => psql(`select adjust_homestead_processing_inventory('${farm}', '${item}', ${quantity})`);
  const xp = (farm: string, skill: string) => psql(`select coalesce(sum(xp), 0) from homestead_skills where profile_id = '${farm}' and skill = '${skill}'`);
  const ask = (sql: string) => psql(`select ${sql}`).then((answer) => JSON.parse(answer) as Record<string, unknown> & { status: string });
  const four = <T>(run: () => Promise<T>) => Promise.all(Array.from({ length: 4 }, run));

  describe("a swing at the land", () => {
    const energy = (farm: string) => psql(`select level, version from homestead_energy where profile_id = '${farm}'`);
    const rock = (farm: string) => psql(`select hits_remaining, version from homestead_land_obstacles where profile_id = '${farm}'`);
    async function field() {
      const farm = await newPlayer();
      await psql(`insert into homestead_land_obstacles (profile_id, obstacle_id, hits_remaining, version) values ('${farm}', 'rock-1', 3, 1)`);
      return farm;
    }
    const swing = (farm: string, key: string, { version = 1, energyVersion = 0, quantity = 2 } = {}) =>
      ask(`swing_homestead_land('${farm}', 'rock-1', ${version}, 2, null, 'stone', ${quantity}, ${energyVersion}, 95, '${NOW}', 3, '${key}')`);

    it("costs and gives once however often it is tried", async () => {
      const farm = await field();
      const tries = await four(() => swing(farm, "swing-key-1"));
      expect(new Set(tries.map((answer) => JSON.stringify(answer))).size).toBe(1);
      expect(tries[0].status).toBe("landed");
      expect([await rock(farm), await energy(farm), await held(farm, "stone"), await xp(farm, "forestry")]).toEqual(["2|2", "95|1", "2", "3"]);
    });

    it("writes nothing when the energy or the rock changed first, or the swing is invalid", async () => {
      const farm = await field();
      expect((await swing(farm, "swing-key-2", { energyVersion: 4 })).status).toBe("energy-stale");
      expect((await swing(farm, "swing-key-2", { version: 9 })).status).toBe("stale");
      await expect(swing(farm, "swing-key-2", { quantity: -1 })).rejects.toThrow();
      expect([await rock(farm), await energy(farm), await held(farm, "stone"), await xp(farm, "forestry")]).toEqual(["3|1", "", "0", "0"]);
      // None of those kept the key.
      expect((await swing(farm, "swing-key-2")).status).toBe("landed");
    });
  });

  describe("a landed fish", () => {
    const land = (farm: string, key: string, species = "bass", bait = "'radish'") =>
      ask(`land_homestead_fish('${farm}', '${species}', ${bait}, '{"species":"${species}","length":310,"news":"new"}', 5, '${key}')`);

    it("lands one fish for one bait, and answers the first catch whatever a later try says it was", async () => {
      const farm = await newPlayer();
      await give(farm, "radish", 2);
      const first = await land(farm, "fish:cast-1");
      expect(first).toMatchObject({ status: "landed", catch: { species: "bass", length: 310, news: "new" } });
      expect(await four(() => land(farm, "fish:cast-1", "trout"))).toEqual([first, first, first, first]);
      expect([await held(farm, "bass"), await held(farm, "trout"), await held(farm, "radish"), await xp(farm, "fishing")]).toEqual(["1", "0", "1", "5"]);
    });

    it("takes nothing without bait, and needs none for a plain cast", async () => {
      const farm = await newPlayer();
      expect((await land(farm, "fish:cast-2")).status).toBe("no-bait");
      expect(await held(farm, "bass")).toBe("0");
      expect((await land(farm, "fish:cast-2", "bass", "null")).status).toBe("landed");
      expect(await held(farm, "bass")).toBe("1");
    });

    it("takes no bait for something that isn't a fish the farm can hold", async () => {
      const farm = await newPlayer();
      await give(farm, "radish", 1);
      await expect(land(farm, "fish:cast-3", "kraken")).rejects.toThrow();
      expect(await held(farm, "radish")).toBe("1");
    });
  });

  describe("a meal", () => {
    async function animal(farm: string, stock: string) {
      const id = randomUUID();
      await psql(`insert into homestead_units (id, profile_id, stock, status, stake, yield_quantity, started_at, ready_at, last_fed_at, permanent)
        values ('${id}', '${farm}', '${stock}', 'working', 5, 2, '2026-12-29T12:00:00Z', '2026-12-30T10:00:00Z', '2026-12-29T12:00:00Z', true)`);
      return id;
    }
    const meal = (source: string, { quantity = 1, straw = 0, bonus = 0, fedAt = NOW } = {}) => ({ fed_at: fedAt, feed_bonus: bonus, straw, take: [{ source, quantity }] });
    const feed = (farm: string, unit: string, meals: object[], key: string, version = 1) =>
      ask(`feed_homestead_unit('${farm}', '${unit}', ${version}, '2026-12-30T14:00:00Z', null, '${JSON.stringify(meals)}', '${key}')`);
    const row = (unit: string) =>
      psql(`select version, feed_bonus, to_char(last_fed_at at time zone 'utc', 'DD HH24'), to_char(ready_at at time zone 'utc', 'DD HH24'), to_char(started_at at time zone 'utc', 'DD HH24') from homestead_units where id = '${unit}'`);
    const UNFED = "1|0|29 12|30 10|29 12";

    it("eats the first meal there is enough for, once however often it is tried", async () => {
      const farm = await newPlayer();
      const hen = await animal(farm, "hen");
      await psql(`select adjust_homestead_feed('${farm}', 5)`);
      const tries = await four(() => feed(farm, hen, [meal("spinach", { bonus: 1 }), meal("feed"), meal("wheat")], "meal-key-1"));
      expect(tries.every((answer) => answer.status === "fed" && answer.meal === 1)).toBe(true);
      expect([await sacks(farm), await row(hen)]).toEqual(["4", "2|0|30 12|30 14|29 12"]);
    });

    it("takes the straw with the feed, and a smaller meal when the larger is not all there", async () => {
      const farm = await newPlayer();
      const sheep = await animal(farm, "pig");
      await psql(`select adjust_homestead_feed('${farm}', 9)`);
      await give(farm, "straw", 2);
      const sizes = [3, 2, 1].map((quantity) => meal("feed", { quantity, straw: quantity, fedAt: `2026-12-30T0${quantity}:00:00Z` }));
      expect(await feed(farm, sheep, sizes, "meal-key-2")).toMatchObject({ status: "fed", meal: 1 });
      expect([await sacks(farm), await held(farm, "straw"), await row(sheep)]).toEqual(["7", "0", "2|0|30 02|30 14|29 12"]);
    });

    it("says what is short and takes nothing", async () => {
      const [strawless, feedless] = [await newPlayer(), await newPlayer()];
      const [first, second] = [await animal(strawless, "pig"), await animal(feedless, "pig")];
      await psql(`select adjust_homestead_feed('${strawless}', 1)`);
      await give(feedless, "straw", 1);
      expect((await feed(strawless, first, [meal("feed", { straw: 1 })], "meal-key-3")).status).toBe("no-bedding");
      expect((await feed(feedless, second, [meal("feed", { straw: 1 })], "meal-key-3")).status).toBe("no-feed");
      expect([await sacks(strawless), await held(feedless, "straw"), await row(first), await row(second)]).toEqual(["1", "1", UNFED, UNFED]);
    });

    it("leaves alone an animal that changed and another farm's, and refuses a meal of nothing", async () => {
      const [farm, other] = [await newPlayer(), await newPlayer()];
      const [mine, theirs] = [await animal(farm, "hen"), await animal(other, "hen")];
      await psql(`select adjust_homestead_feed('${farm}', 5)`);
      expect((await feed(farm, mine, [meal("feed")], "meal-key-4", 2)).status).toBe("moved-on");
      expect((await feed(farm, theirs, [meal("feed")], "meal-key-4")).status).toBe("moved-on");
      await expect(feed(farm, mine, [{ fed_at: NOW, feed_bonus: 0, straw: 0, take: [] }], "meal-key-4")).rejects.toThrow();
      await expect(feed(farm, mine, [meal("feed", { quantity: -3 })], "meal-key-4")).rejects.toThrow();
      expect([await sacks(farm), await row(mine), await row(theirs)]).toEqual(["5", UNFED, UNFED]);
    });
  });

  describe("starting a machine", () => {
    async function mill(farm: string) {
      const id = randomUUID();
      await psql(`insert into homestead_machines (id, profile_id, kind, status) values ('${id}', '${farm}', 'mill', 'idle')`);
      return id;
    }
    const start = (farm: string, machine: string, key: string, inputs: object[] = [{ item: "corn", quantity: 2 }, { item: "wheat", quantity: 1 }], version = 1) =>
      ask(`start_homestead_machine('${farm}', '${machine}', ${version}, '${NOW}', '2026-12-30T13:00:00Z', 'flour', 4, '${JSON.stringify(inputs)}', '${key}')`);
    const state = (machine: string) => psql(`select status, version, units_processing, recipe_id from homestead_machines where id = '${machine}'`);

    it("takes every ingredient and starts, once however often it is tried", async () => {
      const farm = await newPlayer();
      const machine = await mill(farm);
      await give(farm, "corn", 5);
      await give(farm, "wheat", 5);
      expect((await four(() => start(farm, machine, "start-key-1"))).every(({ status }) => status === "started")).toBe(true);
      expect([await held(farm, "corn"), await held(farm, "wheat"), await state(machine)]).toEqual(["3", "4", "working|2|4|flour"]);
      expect((await start(farm, machine, "start-key-2", undefined, 2)).status).toBe("lost");
    });

    it("takes nothing when one ingredient is short, even split over two lines", async () => {
      const farm = await newPlayer();
      const machine = await mill(farm);
      await give(farm, "corn", 3);
      expect((await start(farm, machine, "start-key-3")).status).toBe("short");
      expect((await start(farm, machine, "start-key-3", [{ item: "corn", quantity: 2 }, { item: "corn", quantity: 2 }])).status).toBe("short");
      await expect(start(farm, machine, "start-key-3", [{ item: "corn", quantity: -2 }])).rejects.toThrow();
      expect([await held(farm, "corn"), await state(machine)]).toEqual(["3", "idle|1|0|"]);
    });
  });

  it("picks a bush for its energy once, and neither when one of them changed first", async () => {
    const farm = await newPlayer();
    await psql(`insert into homestead_forage_nodes (profile_id, node_id) values ('${farm}', 'bush')`);
    await psql(`insert into homestead_energy (profile_id, level, updated_at, version) values ('${farm}', 10, '${NOW}', 3)`);
    const pick = (key: string, version = 1, energyVersion = 3) => ask(`pick_homestead_forage('${farm}', 'bush', ${version}, 1, '${NOW}', ${energyVersion}, 25, '${NOW}', '${key}')`);
    const both = () => psql(`select n.picks, n.version, e.level, e.version from homestead_forage_nodes n join homestead_energy e using (profile_id) where profile_id = '${farm}'`);
    expect((await pick("pick-key-1", 9)).status).toBe("stale");
    expect((await pick("pick-key-1", 1, 2)).status).toBe("energy-stale");
    expect(await both()).toBe("0|1|10|3");
    expect((await four(() => pick("pick-key-1"))).every(({ status }) => status === "landed")).toBe(true);
    expect(await both()).toBe("1|2|25|4");
  });

  describe("watering", () => {
    async function bed(farm: string) {
      const id = randomUUID();
      await psql(`insert into homestead_units (id, profile_id, stock, status, stake, yield_quantity, started_at, ready_at)
        values ('${id}', '${farm}', 'wheat', 'working', 5, 2, '2026-12-29T12:00:00Z', '2026-12-31T12:00:00Z')`);
      return id;
    }
    const line = (id: string, version = 1) => ({ id, version, grow_days: 3, days_grown: 1, settled_day: 9, watered_day: 9, care_bonus: 1 });
    const water = (farm: string, beds: object[], key: string) => ask(`water_homestead_units('${farm}', 20, '${NOW}', '${JSON.stringify(beds)}', 2, '${key}')`);
    const can = (farm: string) => psql(`select level from homestead_water where profile_id = '${farm}'`);
    const row = (id: string) => psql(`select version, grow_days, days_grown, settled_day, watered_day, care_bonus, last_watered_at is not null from homestead_units where id = '${id}'`);

    it("waters each bed once from a can that had never been used, and passes over one that changed or isn't theirs", async () => {
      const [farm, other] = [await newPlayer(), await newPlayer()];
      const [first, second, changed, theirs] = [await bed(farm), await bed(farm), await bed(farm), await bed(other)];
      const beds = [line(first), line(changed, 5), line(theirs), line(second)];
      const tries = await four(() => water(farm, beds, "water-key-1"));
      expect(tries.every(({ watered }) => JSON.stringify(watered) === JSON.stringify([first, second]))).toBe(true);
      expect([await can(farm), await xp(farm, "farming"), await can(other)]).toEqual(["18", "4", ""]);
      expect([await row(first), await row(second)]).toEqual(["2|3|1|9|9|1|t", "2|3|1|9|9|1|t"]);
      expect([await row(changed), await row(theirs)].every((found) => found.startsWith("1|") && found.endsWith("|f"))).toBe(true);
    });

    it("stops when the can is empty, and takes nothing when no bed could be watered", async () => {
      const farm = await newPlayer();
      const [first, second] = [await bed(farm), await bed(farm)];
      await psql(`insert into homestead_water (profile_id, level) values ('${farm}', 1)`);
      expect((await water(farm, [line(first, 4)], "water-key-2")).status).toBe("moved-on");
      expect(await can(farm)).toBe("1");
      expect((await water(farm, [line(first), line(second)], "water-key-2")).watered).toEqual([first]);
      expect(await can(farm)).toBe("0");
      expect((await water(farm, [line(second)], "water-key-3")).status).toBe("empty");
      expect((await row(second)).startsWith("1|")).toBe(true);
    });
  });

  describe("stocking a shop", () => {
    const till = "till_opened_at";
    const SHOPS = [
      ["lounge", "homestead_lounge", "stock", ""],
      ["grocery", "empire_grocery", "stock", ""],
      ["restaurant", "homestead_restaurant", "fridge", `(profile_id, seed, layout, menu, shift, ${till})`],
      ["bakery", "homestead_bakery", "fridge", `(profile_id, seed, layout, menu, shift, ${till})`],
    ] as const;

    it.each(SHOPS)("moves the goods onto the %s's shelf with the rest of its row, once", async (venue, table, shelf, columns) => {
      const farm = await newPlayer();
      await psql(`insert into ${table} ${columns || "(profile_id)"} values ('${farm}'${columns ? ", 7, '[]', '{}', '{}', 5" : ""})`);
      await give(farm, "bread", 5);
      const read = async () => JSON.parse(await psql(`select to_jsonb(t) - 'updated_at' from ${table} t where profile_id = '${farm}'`)) as Record<string, unknown> & { version: number };
      const before = await read();
      const after = { ...before, [shelf]: { bread: 4 }, till_takings: 12, collected: 3, version: before.version + 1 };
      const stock = (key: string, quantity = 4, version = before.version) =>
        ask(`stock_homestead_venue('${farm}', '${venue}', ${version}, '${JSON.stringify({ ...after, version: version + 1 })}', '[{"item":"bread","quantity":${quantity}}]', '${key}')`);
      expect((await stock("stock-key-1", 6)).status).toBe("short");
      expect((await stock("stock-key-1", 4, before.version + 7)).status).toBe("moved");
      expect([await read(), await held(farm, "bread")]).toEqual([before, "5"]);
      expect((await four(() => stock("stock-key-1"))).every(({ status }) => status === "stocked")).toBe(true);
      expect([await read(), await held(farm, "bread")]).toEqual([after, "1"]);
    });
  });

  describe("a shot", () => {
    async function hunter(tags: number) {
      const farm = await newPlayer();
      await psql(`insert into homestead_hunt (profile_id, attempt, has_bow, tags_bought, version) values ('${farm}', '{"id":"x"}', true, 2, 4)`);
      if (tags > 0) await give(farm, "hunting_tag", tags);
      return farm;
    }
    const shoot = (farm: string, key: string, tag = true, version = 4) =>
      ask(`settle_homestead_hunt('${farm}', ${version}, null, ${tag}, '[{"item":"prime_venison","quantity":3},{"item":"pelt","quantity":1}]', 9, '${key}')`);
    const left = async (farm: string) => [await psql(`select attempt is null, has_bow, tags_bought, version from homestead_hunt where profile_id = '${farm}'`), await held(farm, "hunting_tag"), await held(farm, "prime_venison"), await held(farm, "pelt"), await xp(farm, "hunting")];

    it("spends the tag and brings the meat home once", async () => {
      const farm = await hunter(2);
      expect((await four(() => shoot(farm, "shot-key-1"))).every(({ status, tag }) => status === "settled" && tag === true)).toBe(true);
      expect(await left(farm)).toEqual(["t|t|2|5", "1", "3", "1", "9"]);
      expect((await shoot(farm, "shot-key-2", true, 5)).status).toBe("moved");
    });

    it("brings nothing home without a tag, and asks for none for small game", async () => {
      const [untagged, small] = [await hunter(0), await hunter(1)];
      expect(await shoot(untagged, "shot-key-3")).toMatchObject({ status: "settled", tag: false });
      expect(await left(untagged)).toEqual(["t|t|2|5", "0", "0", "0", "0"]);
      await shoot(small, "shot-key-3", false);
      expect(await left(small)).toEqual(["t|t|2|5", "1", "3", "1", "9"]);
    });
  });

  describe("materials set aside for a purchase", () => {
    const hold = (farm: string, key: string, wood = 15) => ask(`hold_homestead_goods('${farm}', '[{"item":"wood","quantity":${wood}},{"item":"stone","quantity":2}]', '${key}')`);
    const settle = (farm: string, key: string, spent: boolean) => ask(`settle_homestead_held_goods('${farm}', '${key}', ${spent})`);
    const sweep = (farm: string) => psql(`select return_stranded_homestead_goods('${farm}')`);
    const has = async (farm: string) => [await held(farm, "wood"), await held(farm, "stone"), await psql(`select count(*) from homestead_held_goods where profile_id = '${farm}'`)];
    async function builder() {
      const farm = await newPlayer();
      await give(farm, "wood", 20);
      await give(farm, "stone", 5);
      return farm;
    }

    it("are taken once, and once the purchase lands nothing puts them back", async () => {
      const farm = await builder();
      expect((await four(() => hold(farm, "hold-key-1"))).every(({ status }) => status === "held")).toBe(true);
      expect(await has(farm)).toEqual(["5", "3", "1"]);
      expect((await settle(farm, "hold-key-1", true)).status).toBe("spent");
      expect((await settle(farm, "hold-key-1", false)).status).toBe("gone");
      expect(await has(farm)).toEqual(["5", "3", "0"]);
    });

    it("go back once when it does not, and none are taken when one is short", async () => {
      const farm = await builder();
      expect(await hold(farm, "hold-key-2", 21)).toMatchObject({ status: "short", item: "wood" });
      expect(await has(farm)).toEqual(["20", "5", "0"]);
      await hold(farm, "hold-key-2");
      await four(() => settle(farm, "hold-key-2", false));
      expect(await has(farm)).toEqual(["20", "5", "0"]);
    });

    it("are put back after a purchase that was cut off, but not under one still being made", async () => {
      const farm = await builder();
      await hold(farm, "hold-key-3");
      expect(await sweep(farm)).toBe("0");
      await psql(`update homestead_held_goods set created_at = now() - interval '16 minutes' where profile_id = '${farm}'`);
      const swept = await four(() => sweep(farm));
      expect(swept.map(Number).reduce((sum, count) => sum + count, 0)).toBe(1);
      expect(await has(farm)).toEqual(["20", "5", "0"]);
    });
  });

  it("is closed to anyone but the server", async () => {
    const open = await psql(`select count(*) from pg_proc p, unnest(array['anon', 'authenticated']) as r(name)
      where p.proname in ('swing_homestead_land', 'land_homestead_fish', 'feed_homestead_unit', 'homestead_kept_answer', 'keep_homestead_answer',
        'take_homestead_goods', 'start_homestead_machine', 'pick_homestead_forage', 'water_homestead_units', 'stock_homestead_venue',
        'settle_homestead_hunt', 'hold_homestead_goods', 'settle_homestead_held_goods', 'return_stranded_homestead_goods') and has_function_privilege(r.name, p.oid, 'execute')`);
    expect(open).toBe("0");
  });
});
