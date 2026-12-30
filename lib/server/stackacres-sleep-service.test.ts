import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOT_SLEEPY, STACKACRES_DAY_MS, STACKACRES_HOUR_MS, WAKE_HOUR, gameHourAt, growDayAt } from "@/lib/stackacres/clock";
import { earlyNight } from "@/lib/stackacres/early-night";
import { sownCrop } from "@/lib/stackacres/crop-days";
import { isRainyDay } from "@/lib/stackacres/weather";
import { ENERGY_MAX, energyAt } from "@/lib/stackacres/energy";
import { ensureProfile } from "./profile-store";
import { __resetStackAcresClockForTest, writeStackAcresClockOffset } from "./stackacres-clock-store";
import { insertStackAcresHiredHand } from "./stackacres-hired-hand-store";
import { beginStackAcresDay, harvestStackAcres, readStackAcres, settleStackAcresRain, sleepStackAcres, stockStackAcres, waterStackAcres } from "./stackacres-service";
import { __resetStackAcresSoilTilesForTest, placeStackAcresSoilTile } from "./stackacres-soil-store";
import { __resetStackAcresSprinklersForTest, placeStackAcresSprinkler } from "./stackacres-sprinkler-store";
import { adjustStackAcresSeedStock } from "./stackacres-seed-store";
import {
  __resetStackAcresForTest,
  adjustStackAcresInventory,
  createStackAcresUnit,
  listStackAcresUnits,
  waterStackAcresUnit,
  writeStackAcresEnergy,
} from "./stackacres-store";

vi.mock("./stackacres-store", { spy: true });

const at = (hour: number) => new Date(2_000 * STACKACRES_DAY_MS + hour * STACKACRES_HOUR_MS);

async function newFarm(): Promise<string> {
  const token = randomUUID();
  await ensureProfile(token);
  return token;
}

describe("sleeping in the farmhouse bed", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresClockForTest();
  });

  it("wakes at exactly 6 AM when slept at night", async () => {
    for (const hour of [18, 22, 3]) {
      const token = await newFarm();
      const now = at(hour);
      const view = await sleepStackAcres(token, now);
      expect(gameHourAt(view.clock.serverNowMs, view.clock.offsetMs)).toBe(WAKE_HOUR);
      expect((await readStackAcres(token, now)).clock.offsetMs).toBe(view.clock.offsetMs);
    }
  });

  it("changes nothing but the clock and energy", async () => {
    const token = await newFarm();
    const now = at(22);
    const before = await readStackAcres(token, now);
    const after = await sleepStackAcres(token, now);
    expect(after.profile.goldBalance).toBe(before.profile.goldBalance);
    expect(after.units).toEqual(before.units);
    expect(after.clock.offsetMs).toBe(8 * STACKACRES_HOUR_MS);
  });

  it("fills energy to full, past the waiting cap", async () => {
    const token = await newFarm();
    const profile = await ensureProfile(token);
    const now = at(20);
    await writeStackAcresEnergy(profile.id, 0, { level: 7, updatedAt: now.toISOString() });
    expect(energyAt((await readStackAcres(token, now)).energy, now)).toBe(7);
    const view = await sleepStackAcres(token, now);
    expect(energyAt(view.energy, now)).toBe(ENERGY_MAX);
    expect(energyAt((await readStackAcres(token, now)).energy, now)).toBe(ENERGY_MAX);
  });

  it("lets a new farm turn in from noon once, after its first beds are watered", async () => {
    const token = await newFarm();
    const profile = await ensureProfile(token);
    const sow = async (now: Date, offset: number) => {
      const unit = await createStackAcresUnit(profile.id, {
        stock: "radish", stake: 0, yieldQuantity: 1, startedAt: now, readyAt: new Date(now.getTime() + STACKACRES_DAY_MS),
        lastFedAt: null, lastWateredAt: null, permanent: false, crop: sownCrop(1, growDayAt(now.getTime(), offset)),
      });
      await waterStackAcres(token, unit.id, now).catch(() => undefined);
      return unit;
    };
    const noon = at(12);
    await expect(sleepStackAcres(token, noon), "an empty farm waits for evening").rejects.toThrow(NOT_SLEEPY);
    await sow(at(9), 0);
    await expect(sleepStackAcres(token, at(11)), "the morning is too early").rejects.toThrow(NOT_SLEEPY);
    const morning = await sleepStackAcres(token, noon);
    expect(gameHourAt(morning.clock.serverNowMs, morning.clock.offsetMs)).toBe(WAKE_HOUR);
    expect(morning.units[0].state).toBe("ready");

    // Picked, sown again and watered the same day: the farm looks just as new, and still has to wait for six.
    await harvestStackAcres(token, { unitIds: [morning.units[0].id] }, new Date(morning.clock.serverNowMs));
    const nextNoon = new Date(noon.getTime() + 7 * STACKACRES_HOUR_MS);
    await sow(nextNoon, morning.clock.offsetMs);
    expect(earlyNight(gameHourAt(nextNoon.getTime(), morning.clock.offsetMs), (await readStackAcres(token, nextNoon)).units)).toBe(true);
    await expect(sleepStackAcres(token, nextNoon)).rejects.toThrow(NOT_SLEEPY);
  });

  it("leaves energy alone when it is too early to sleep", async () => {
    const token = await newFarm();
    const profile = await ensureProfile(token);
    const now = at(12);
    await writeStackAcresEnergy(profile.id, 0, { level: 7, updatedAt: now.toISOString() });
    await expect(sleepStackAcres(token, now)).rejects.toThrow(NOT_SLEEPY);
    expect(energyAt((await readStackAcres(token, now)).energy, now)).toBe(7);
  });

  it("grows a crop watered that day by exactly one day overnight, and leaves an unwatered one", async () => {
    const evening = at(19);
    const eveningDay = growDayAt(evening.getTime(), 0);
    const morningDay = growDayAt(evening.getTime(), 11 * STACKACRES_HOUR_MS);
    let token = await newFarm();
    let profile = await ensureProfile(token);
    while (isRainyDay(profile.id, eveningDay) || isRainyDay(profile.id, morningDay)) {
      token = await newFarm();
      profile = await ensureProfile(token);
    }
    const sow = () =>
      createStackAcresUnit(profile.id, {
        stock: "radish",
        stake: 0,
        yieldQuantity: 1,
        startedAt: evening,
        readyAt: new Date(evening.getTime() + STACKACRES_DAY_MS),
        lastFedAt: null,
        lastWateredAt: null,
        permanent: false,
        crop: sownCrop(1, growDayAt(evening.getTime(), 0)),
      });
    const watered = await sow();
    const dry = await sow();
    await waterStackAcres(token, watered.id, evening);

    const morning = await sleepStackAcres(token, evening);
    const now = new Date(morning.clock.serverNowMs);
    const after = (await readStackAcres(token, now)).units;
    expect(after.find((unit) => unit.id === watered.id)?.state).toBe("ready");
    expect(after.find((unit) => unit.id === dry.id)?.state).toBe("dry");
  });

  it("rain writes the same wateredDay field used by overnight growth", async () => {
    const evening = at(19);
    let token = await newFarm();
    let profile = await ensureProfile(token);
    const morningDay = growDayAt(evening.getTime(), 11 * STACKACRES_HOUR_MS);
    while (!isRainyDay(profile.id, morningDay)) {
      token = await newFarm();
      profile = await ensureProfile(token);
    }
    const crop = await createStackAcresUnit(profile.id, {
      stock: "radish",
      stake: 0,
      yieldQuantity: 1,
      startedAt: evening,
      readyAt: new Date(evening.getTime() + 2 * STACKACRES_DAY_MS),
      lastFedAt: null,
      lastWateredAt: null,
      permanent: false,
      crop: sownCrop(2, growDayAt(evening.getTime(), 0)),
    });
    const view = await sleepStackAcres(token, evening);
    const watered = view.units.find((unit) => unit.id === crop.id);
    expect(watered?.wateredDay).toBe(morningDay);
    expect(watered?.isWatered).toBe(true);
  });

  it("refuses by day with the friendly line", async () => {
    const token = await newFarm();
    await expect(sleepStackAcres(token, at(12))).rejects.toThrow(NOT_SLEEPY);
    expect((await readStackAcres(token, at(12))).clock.offsetMs).toBe(0);
  });

  it("refuses a second sleep right after, because it is morning", async () => {
    const token = await newFarm();
    const now = at(23);
    const first = await sleepStackAcres(token, now);
    await expect(sleepStackAcres(token, new Date(now.getTime() + 1_000))).rejects.toThrow(NOT_SLEEPY);
    expect((await readStackAcres(token, now)).clock.offsetMs).toBe(first.clock.offsetMs);
  });

  it("lets only one of two racing sleeps move the clock", async () => {
    const token = await newFarm();
    const now = at(20);
    const results = await Promise.allSettled([sleepStackAcres(token, now), sleepStackAcres(token, now)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await readStackAcres(token, now)).clock.offsetMs).toBe(10 * STACKACRES_HOUR_MS);
  });

  it("only writes over the offset it read", async () => {
    const profile = await ensureProfile(randomUUID());
    expect(await writeStackAcresClockOffset(profile.id, 0, 100, at(20))).toBe(true);
    expect(await writeStackAcresClockOffset(profile.id, 0, 200, at(20))).toBe(false);
    expect(await writeStackAcresClockOffset(profile.id, 100, 200, at(20))).toBe(true);
  });
});

describe("a new farm's first morning", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresClockForTest();
  });

  it("starts at 6 AM whatever time of day the player arrives", async () => {
    for (const hour of [0, 5.9, 6, 12, 18, 23.5]) {
      const token = await newFarm();
      const now = at(hour);
      const view = await beginStackAcresDay(token, now);
      expect(gameHourAt(view.clock.serverNowMs, view.clock.offsetMs)).toBeCloseTo(WAKE_HOUR, 5);
      expect(view.clock.fresh).toBe(false);
      expect((await readStackAcres(token, now)).clock.offsetMs).toBe(view.clock.offsetMs);
    }
  });

  it("is written once, so a second call or another tab leaves the morning alone", async () => {
    const token = await newFarm();
    const first = await beginStackAcresDay(token, at(20));
    const again = await beginStackAcresDay(token, at(21));
    expect(again.clock.offsetMs).toBe(first.clock.offsetMs);
  });

  it("leaves a farm that has already slept as it is", async () => {
    const token = await newFarm();
    const slept = await sleepStackAcres(token, at(22));
    const view = await beginStackAcresDay(token, at(23));
    expect(view.clock.offsetMs).toBe(slept.clock.offsetMs);
  });

  it("never moves the clock under a hired hand, whose wage is paid by game day", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await insertStackAcresHiredHand(profile.id, "Earl", 2_000, at(10));
    expect((await readStackAcres(token, at(20))).clock.fresh).toBe(false);
    expect((await beginStackAcresDay(token, at(20))).clock.offsetMs).toBe(0);
  });
});

describe("rain across a day turnover", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresClockForTest();
    __resetStackAcresSoilTilesForTest();
    __resetStackAcresSprinklersForTest();
  });
  const evening = at(19);
  const nextMorning = at(24 + WAKE_HOUR + 1);
  const today = growDayAt(evening.getTime(), 0);

  async function farmWithWeather(rain: { today: boolean; tomorrow: boolean }) {
    for (;;) {
      const token = await newFarm();
      const profile = await ensureProfile(token);
      if (isRainyDay(profile.id, today) === rain.today && isRainyDay(profile.id, today + 1) === rain.tomorrow) {
        return { token, profileId: profile.id };
      }
    }
  }

  const sow = (profileId: string, extra: Partial<Parameters<typeof createStackAcresUnit>[1]> = {}) =>
    createStackAcresUnit(profileId, {
      stock: "potato",
      stake: 0,
      yieldQuantity: 1,
      startedAt: evening,
      readyAt: new Date(evening.getTime() + 3 * STACKACRES_DAY_MS),
      lastFedAt: null,
      lastWateredAt: null,
      permanent: false,
      crop: sownCrop(3, today),
      ...extra,
    });
  const unitOf = async (token: string, id: string, now: Date) =>
    (await readStackAcres(token, now)).units.find((unit) => unit.id === id);

  it("waters the crops of a player who stayed up past 6 AM", async () => {
    const { token, profileId } = await farmWithWeather({ today: false, tomorrow: true });
    const crop = await sow(profileId);
    const view = await settleStackAcresRain(token, nextMorning);
    expect(view.rainy).toBe(true);
    expect(view.units.find((unit) => unit.id === crop.id)).toMatchObject({ isWatered: true, wateredDay: today + 1 });
  });

  it("counts the day's rain when the player goes to bed without the browser having asked", async () => {
    const { token, profileId } = await farmWithWeather({ today: true, tomorrow: false });
    const crop = await sow(profileId);
    await sleepStackAcres(token, evening);
    expect((await unitOf(token, crop.id, evening))?.daysGrown).toBe(1);
  });

  it("keeps the days a sprinkler has already grown", async () => {
    const { token, profileId } = await farmWithWeather({ today: false, tomorrow: true });
    await placeStackAcresSoilTile(profileId, 4, 10);
    await adjustStackAcresInventory(profileId, "wood", 10);
    expect(await placeStackAcresSprinkler(profileId, 5, 10, "wooden", false)).toBe("placed");
    const crop = await sow(profileId, { soilSlot: 0, crop: { ...sownCrop(3, today - 2), wateredDay: today - 2 } });
    expect((await unitOf(token, crop.id, evening))?.daysGrown).toBe(2);
    await sleepStackAcres(token, evening);
    expect(await unitOf(token, crop.id, evening)).toMatchObject({ daysGrown: 3, state: "ready" });
  });

  it("waters a seed sown while it is raining", async () => {
    const { token, profileId } = await farmWithWeather({ today: true, tomorrow: false });
    await placeStackAcresSoilTile(profileId, 4, 10);
    await adjustStackAcresSeedStock(profileId, "carrot", 1);
    const view = await stockStackAcres(token, { stock: "carrot", tile: { tx: 4, ty: 10 } }, evening);
    expect(view.units[0]).toMatchObject({ stock: "carrot", isWatered: true, wateredDay: today });
  });

  it("leaves the Greenhouse dry, and does nothing at all on a dry day", async () => {
    const wet = await farmWithWeather({ today: true, tomorrow: false });
    const indoors = await sow(wet.profileId, { housedIn: "greenhouse" });
    await settleStackAcresRain(wet.token, evening);
    expect((await unitOf(wet.token, indoors.id, evening))?.isWatered).toBe(false);

    const dry = await farmWithWeather({ today: false, tomorrow: false });
    const outdoors = await sow(dry.profileId);
    await settleStackAcresRain(dry.token, evening);
    expect((await unitOf(dry.token, outdoors.id, evening))?.isWatered).toBe(false);
  });

  it("is worth one watering a day however many times it is asked for", async () => {
    const { token, profileId } = await farmWithWeather({ today: true, tomorrow: false });
    const crop = await sow(profileId);
    await settleStackAcresRain(token, evening);
    const once = (await listStackAcresUnits(profileId)).find((row) => row.id === crop.id);
    await settleStackAcresRain(token, evening);
    expect((await listStackAcresUnits(profileId)).find((row) => row.id === crop.id)).toEqual(once);
  });

  it("still wakes the player when the morning's rain can't be written, and the next ask waters the crops", async () => {
    const { token, profileId } = await farmWithWeather({ today: false, tomorrow: true });
    const crop = await sow(profileId);
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(waterStackAcresUnit).mockRejectedValueOnce(new Error("dropped"));
    const view = await sleepStackAcres(token, evening);
    expect(gameHourAt(view.clock.serverNowMs, view.clock.offsetMs)).toBe(WAKE_HOUR);
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
    expect((await unitOf(token, crop.id, evening))?.isWatered).toBe(false);
    await settleStackAcresRain(token, evening);
    expect((await unitOf(token, crop.id, evening))?.isWatered).toBe(true);
  });
});
