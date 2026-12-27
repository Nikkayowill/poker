import { describe, expect, it } from "vitest";
import { STACKACRES_CATALOGUE } from "./catalogue";
import {
  effectiveStackAcresCycle,
  hungryAtFor,
  isStackAcresUnitDry,
  isStackAcresUnitHungry,
  isStackAcresUnitReady,
  optimisticallyFedUnit,
  optimisticallyRestartedUnit,
  optimisticallyStockedUnit,
  optimisticallyWateredUnit,
  isUnwateredSeedRow,
  toStackAcresUnitSnapshots,
  withLocalClockUnit,
  type StackAcresUnitRow,
} from "./units";

const NOW = new Date("2026-09-04T00:00:00.000Z");
const DAY = 100;

const snaps = (rows: readonly StackAcresUnitRow[], now: Date = NOW, ...rest: [ReadonlySet<string>?, number?]) =>
  toStackAcresUnitSnapshots(rows, now, DAY, ...rest);
const isReady = (r: StackAcresUnitRow, now: Date = NOW, day = DAY) => isStackAcresUnitReady(r, now, day);

function row(overrides: Partial<StackAcresUnitRow> = {}): StackAcresUnitRow {
  return {
    id: "unit-1",
    status: "working",
    stock: "hen",
    stake: 25,
    yieldQuantity: 4,
    startedAt: new Date(NOW.getTime() - 10 * 60 * 1000).toISOString(),
    readyAt: new Date(NOW.getTime() + 5 * 60 * 1000).toISOString(),
    lastFedAt: new Date(NOW.getTime() - 60 * 1000).toISOString(),
    lastWateredAt: null,
    muckFee: null,
    permanent: false,
    version: 1,
    housedIn: null,
    soilSlot: null,
    ...overrides,
  };
}

describe("hungryAtFor", () => {
  it("is lastFedAt plus the kind's hungerMs for livestock", () => {
    const fedAt = new Date(NOW.getTime() - 60 * 1000).toISOString();
    expect(hungryAtFor(row({ stock: "hen", lastFedAt: fedAt }))).toBe(
      new Date(Date.parse(fedAt) + 8 * 60 * 1000).toISOString(),
    );
  });
});

describe("isStackAcresUnitHungry / isStackAcresUnitReady", () => {
  it("a ready working unit reports ready", () => {
    const r = row({ readyAt: new Date(NOW.getTime() - 1000).toISOString() });
    expect(isReady(r, NOW)).toBe(true);
  });

  it("a hungry animal is never ready, even past its own readyAt", () => {
    const r = row({
      stock: "cattle",
      lastFedAt: new Date(NOW.getTime() - 9 * 60 * 60 * 1000).toISOString(),
      readyAt: new Date(NOW.getTime() - 1000).toISOString(),
    });
    expect(isStackAcresUnitHungry(r, NOW)).toBe(true);
    expect(isReady(r, NOW)).toBe(false);
  });

  it("potatoes still need their days of growth before they are ready", () => {
    const r = row({
      stock: "potato",
      lastFedAt: null,
      lastWateredAt: NOW.toISOString(),
      growDays: 3,
      daysGrown: 1,
      settledDay: DAY,
      wateredDay: DAY,
    });
    expect(isReady(r, NOW)).toBe(false);
  });

  it("a mucked row is never hungry or ready", () => {
    const r = row({ status: "mucked", muckFee: 22 });
    expect(isStackAcresUnitHungry(r, NOW)).toBe(false);
    expect(isReady(r, NOW)).toBe(false);
  });
});

describe("effectiveStackAcresCycle", () => {
  const HEN_DEF = STACKACRES_CATALOGUE.hen;
  const DURATION = HEN_DEF.durationMs;

  it("a hen still hungry at its own readyAt computes a fresh cycle starting exactly there", () => {
    const readyAtMs = NOW.getTime();
    const r = row({
      startedAt: new Date(readyAtMs - DURATION).toISOString(),
      readyAt: new Date(readyAtMs).toISOString(),
      lastFedAt: new Date(readyAtMs - DURATION).toISOString(),
    });
    const at = new Date(readyAtMs + 2 * 60 * 1000);

    const effective = effectiveStackAcresCycle(r, at);
    expect(effective).toEqual({
      startedAt: new Date(readyAtMs).toISOString(),
      readyAt: new Date(readyAtMs + DURATION).toISOString(),
      lastFedAt: new Date(readyAtMs).toISOString(),
    });
    expect(isReady(r, at)).toBe(false);
    expect(isStackAcresUnitHungry(r, at)).toBe(false);
  });

  it("fast-forwards through every cycle spoiled in a row when left unfed for hours", () => {
    const startMs = NOW.getTime();
    const readyAtMs = startMs + DURATION;
    const r = row({
      startedAt: new Date(startMs).toISOString(),
      readyAt: new Date(readyAtMs).toISOString(),
      lastFedAt: new Date(startMs).toISOString(),
    });
    const at = new Date(readyAtMs + 3 * 60 * 60 * 1000 + 5 * 60 * 1000);
    const spoiledCycles = 12;
    const effectiveStartMs = readyAtMs + spoiledCycles * DURATION;

    const effective = effectiveStackAcresCycle(r, at);
    expect(effective).toEqual({
      startedAt: new Date(effectiveStartMs).toISOString(),
      readyAt: new Date(effectiveStartMs + DURATION).toISOString(),
      lastFedAt: new Date(effectiveStartMs).toISOString(),
    });
    expect(isStackAcresUnitHungry(r, at)).toBe(false);
    expect(isReady(r, at)).toBe(false);

    const [snap] = snaps([r], at);
    expect(snap.state).toBe("working");
    expect(snap.startedAt).toBe(new Date(effectiveStartMs).toISOString());
    expect(snap.readyAt).toBe(new Date(effectiveStartMs + DURATION).toISOString());
  });

  it("leaves a non-spoils unit's own fields completely unchanged, however hungry-past-ready it looks", () => {
    const cattle = row({
      stock: "cattle",
      startedAt: new Date(NOW.getTime() - 40 * 60 * 60 * 1000).toISOString(),
      readyAt: new Date(NOW.getTime() - 16 * 60 * 60 * 1000).toISOString(),
      lastFedAt: new Date(NOW.getTime() - 40 * 60 * 60 * 1000).toISOString(),
    });
    const farFuture = new Date(NOW.getTime() + 100 * 24 * 60 * 60 * 1000);

    const effective = effectiveStackAcresCycle(cattle, farFuture);
    expect(effective).toEqual({
      startedAt: cattle.startedAt,
      readyAt: cattle.readyAt,
      lastFedAt: cattle.lastFedAt,
    });
    expect(isStackAcresUnitHungry(cattle, farFuture)).toBe(true);
    expect(isStackAcresUnitReady(cattle, farFuture, 0)).toBe(false);
  });
});

describe("toStackAcresUnitSnapshots", () => {
  it("maps a ready row with progress 1 and no fee", () => {
    const [snap] = snaps(
      [row({ readyAt: new Date(NOW.getTime() - 1000).toISOString() })],
      NOW,
    );
    expect(snap.state).toBe("ready");
    expect(snap.progress).toBe(1);
    expect(snap.muckFee).toBeNull();
  });

  it("maps a hungry row as hungry, not working or ready", () => {
    const [snap] = snaps(
      [
        row({
          stock: "cattle",
          lastFedAt: new Date(NOW.getTime() - 9 * 60 * 60 * 1000).toISOString(),
        }),
      ],
      NOW,
    );
    expect(snap.state).toBe("hungry");
    expect(snap.hungryAt).not.toBeNull();
  });
});

const THIRSTY_CROP = STACKACRES_CATALOGUE.tomato;
const GROW_DAYS = THIRSTY_CROP.growDays ?? 0;

function crop(overrides: Partial<StackAcresUnitRow> = {}): StackAcresUnitRow {
  return row({
    stock: "tomato",
    stake: THIRSTY_CROP.seedCost,
    yieldQuantity: 3,
    lastFedAt: null,
    growDays: GROW_DAYS,
    daysGrown: 0,
    settledDay: DAY,
    wateredDay: null,
    ...overrides,
  });
}

const watered = (overrides: Partial<StackAcresUnitRow> = {}) =>
  crop({ lastWateredAt: NOW.toISOString(), wateredDay: DAY, ...overrides });

describe("sown seed", () => {
  const seed = () => snaps([crop()])[0];

  it("is flagged seed only while it waits for its first water", () => {
    expect(seed().seed).toBe(true);
    expect(isUnwateredSeedRow(crop())).toBe(true);
    const grown = crop({ lastWateredAt: NOW.toISOString(), daysGrown: 1, wateredDay: DAY - 1, settledDay: DAY - 1 });
    expect(snaps([grown])[0].seed).toBe(false);
    expect(snaps([row()])[0].seed).toBe(false);
  });

  it("predicts a sown crop as seed and an animal as working", () => {
    const base = { id: "n", permanent: false, inGreenhouse: false, nowMs: NOW.getTime(), day: DAY };
    const cropUnit = optimisticallyStockedUnit({ ...base, stock: "tomato" });
    expect(cropUnit.seed).toBe(true);
    expect(cropUnit.state).toBe("dry");
    expect(cropUnit.isWatered).toBe(false);
    expect(cropUnit.growDays).toBe(9);
    const hen = optimisticallyStockedUnit({ ...base, stock: "hen" });
    expect(hen.state).toBe("working");
    expect(hen.growDays).toBeUndefined();
  });

  it("predicts a Greenhouse crop and an enriched bed as shorter, never below a day", () => {
    const base = { id: "n", permanent: false, nowMs: NOW.getTime(), day: DAY };
    expect(optimisticallyStockedUnit({ ...base, stock: "tomato", inGreenhouse: true }).growDays).toBe(4);
    expect(optimisticallyStockedUnit({ ...base, stock: "tomato", inGreenhouse: false, enriched: true }).growDays).toBe(7);
    expect(optimisticallyStockedUnit({ ...base, stock: "radish", inGreenhouse: true, enriched: true }).growDays).toBe(1);
  });

  it("predicts watering a seed as wet today, with no growth until the turnover", () => {
    const wet = optimisticallyWateredUnit(seed(), DAY);
    expect(wet.state).toBe("working");
    expect(wet.isWatered).toBe(true);
    expect(wet.seed).toBe(false);
    expect(wet.wateredDay).toBe(DAY);
    expect(wet.daysGrown).toBe(0);
  });

  it("predicts a bought crop restarting as seed", () => {
    const stocked = optimisticallyStockedUnit({
      id: "n",
      stock: "tomato",
      permanent: true,
      inGreenhouse: false,
      nowMs: NOW.getTime(),
      day: DAY,
    });
    const restarted = optimisticallyRestartedUnit(
      { ...stocked, state: "ready", progress: 1, isWatered: true, daysGrown: GROW_DAYS },
      NOW.getTime() + 1000,
      DAY + GROW_DAYS,
    );
    expect(restarted.seed).toBe(true);
    expect(restarted.daysGrown).toBe(0);
    expect(restarted.settledDay).toBe(DAY + GROW_DAYS);
  });

  it("predicts a bought crop on a sprinkled bed restarting watered", () => {
    const stocked = optimisticallyStockedUnit({
      id: "n",
      stock: "tomato",
      permanent: true,
      inGreenhouse: false,
      nowMs: NOW.getTime(),
      day: DAY,
    });
    const restarted = optimisticallyRestartedUnit(
      { ...stocked, state: "ready", progress: 1, isWatered: true, seed: false, selfWatering: true },
      NOW.getTime() + 1000,
      DAY,
    );
    expect(restarted.seed).toBe(false);
    expect(restarted.state).toBe("working");
  });

  it("tells the browser a sprinkled crop never dries", () => {
    const sprinkled = snaps([crop({ id: "p" })], NOW, new Set(["p"]))[0];
    expect(sprinkled.selfWatering).toBe(true);
    expect(sprinkled.state).toBe("working");
    expect(sprinkled.thirstyAt).toBeNull();
  });
});

describe("isStackAcresUnitDry", () => {
  it("is wet on the day it was watered and dry on the next", () => {
    expect(isStackAcresUnitDry(watered(), DAY)).toBe(false);
    expect(isStackAcresUnitDry(watered({ settledDay: DAY - 1, wateredDay: DAY - 1 }), DAY)).toBe(true);
  });

  it("is never true for livestock, wheat or a sprinkled bed", () => {
    expect(isStackAcresUnitDry(row({ stock: "cattle" }), DAY)).toBe(false);
    expect(isStackAcresUnitDry(crop({ stock: "wheat", growDays: 4 }), DAY)).toBe(false);
    expect(isStackAcresUnitDry(crop(), DAY, true)).toBe(false);
  });

  it("is never true once the crop has finished growing", () => {
    expect(isStackAcresUnitDry(crop({ daysGrown: GROW_DAYS }), DAY + 5)).toBe(false);
  });
});

describe("growth at the morning turnover", () => {
  it("gains a day overnight when watered, and not otherwise", () => {
    const wetToday = watered({ daysGrown: 1 });
    const next = snaps([wetToday], NOW)[0];
    expect(next.state).toBe("working");
    const tomorrow = withLocalClockUnit(next, NOW.getTime(), DAY + 1);
    expect(tomorrow.daysGrown).toBe(2);
    expect(tomorrow.state).toBe("dry");
    expect(tomorrow.isWatered).toBe(false);
    const dayAfter = withLocalClockUnit(tomorrow, NOW.getTime(), DAY + 2);
    expect(dayAfter.daysGrown).toBe(2);
    expect(dayAfter.state).toBe("dry");
  });

  it("does not count a turnover twice when aged repeatedly", () => {
    const [snap] = snaps([watered()]);
    const once = withLocalClockUnit(snap, NOW.getTime(), DAY + 1);
    const again = withLocalClockUnit(once, NOW.getTime() + 1000, DAY + 1);
    expect(again.daysGrown).toBe(once.daysGrown);
  });

  it("time away is not credited: one watered day, then it waits dry", () => {
    const [snap] = snaps([watered()]);
    const later = withLocalClockUnit(snap, NOW.getTime(), DAY + 20);
    expect(later.daysGrown).toBe(1);
    expect(later.state).toBe("dry");
  });

  it("a ripe crop stays ripe and collectable however long it waits", () => {
    const ripe = crop({ daysGrown: GROW_DAYS, wateredDay: DAY - 3, settledDay: DAY - 3 });
    expect(isReady(ripe, NOW, DAY + 30)).toBe(true);
    const [snap] = snaps([ripe]);
    expect(snap.state).toBe("ready");
    expect(snap.isWatered).toBe(true);
    expect(snap.progress).toBe(1);
  });

  it("a dry crop is not ready even if the calendar says it should be", () => {
    expect(isReady(crop({ daysGrown: GROW_DAYS - 1 }), NOW, DAY + 10)).toBe(false);
  });
});

describe("optimisticallyFedUnit", () => {
  const HUNGER = STACKACRES_CATALOGUE.hen.hungerMs ?? 0;

  it("pushes readyAt forward by exactly the time spent starving", () => {
    const readyAt = NOW.getTime() + 5 * 60 * 1000;
    const hungryAt = NOW.getTime() - 2 * 60 * 1000;
    const [hungry] = snaps(
      [
        row({
          stock: "hen",
          readyAt: new Date(readyAt).toISOString(),
          lastFedAt: new Date(hungryAt - HUNGER).toISOString(),
        }),
      ],
      NOW,
    );
    expect(hungry.state).toBe("hungry");

    const fed = optimisticallyFedUnit(hungry, NOW.getTime());
    expect(Date.parse(fed.readyAt)).toBe(readyAt + 2 * 60 * 1000);
  });

  it("restarts the feed window from the moment it was fed", () => {
    const [hungry] = snaps(
      [row({ stock: "hen", lastFedAt: new Date(NOW.getTime() - 60 * 60 * 1000).toISOString() })],
      NOW,
    );
    const fed = optimisticallyFedUnit(hungry, NOW.getTime());
    expect(Date.parse(fed.hungryAt ?? "")).toBe(NOW.getTime() + HUNGER);
  });
});

describe("optimisticallyWateredUnit", () => {
  it("marks the soil wet today and keeps the days already grown", () => {
    const dry = crop({ lastWateredAt: NOW.toISOString(), daysGrown: 2, wateredDay: DAY - 1, settledDay: DAY - 1 });
    const [snap] = snaps([dry]);
    expect(snap.state).toBe("dry");
    expect(snap.daysGrown).toBe(3);

    const wet = optimisticallyWateredUnit(snap, DAY);
    expect(wet.state).toBe("working");
    expect(wet.wateredDay).toBe(DAY);
    expect(wet.daysGrown).toBe(3);
  });

  it("shows the small harvest bonus earned by manual watering", () => {
    const [snap] = snaps([crop()]);
    expect(optimisticallyWateredUnit(snap, DAY).careBonus).toBe(1);
    expect(optimisticallyWateredUnit({ ...snap, careBonus: 2 }, DAY).careBonus).toBe(2);
  });
});
