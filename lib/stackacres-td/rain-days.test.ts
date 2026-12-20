import { describe, expect, it } from "vitest";
import { rainyDaysAround, isRainyDay } from "@/lib/stackacres/weather";
import { allLines, composeChat } from "./npc-talk";
import { seededRandom, stepsFor, type Routine } from "./npc-routine";
import { NPC_ROUTINES, NPC_STATIONS, scheduleFor } from "./npc-schedules";
import { TownTalk, type Moment } from "./town-talk";

const DRY_ONLY = ["Nice and bright out.", "Not a cloud about.", "Sun's right overhead.", "Makes a change from rain.", "Too hot to think.", "Nice light this evening."];

describe("rainy days around today", () => {
  it("lists exactly the rainy ones among yesterday, today and tomorrow", () => {
    for (let day = 0; day < 200; day += 1) {
      const expected = [day - 1, day, day + 1].filter((d) => isRainyDay("p1", d));
      expect(rainyDaysAround("p1", day)).toEqual(expected);
    }
  });
});

describe("rain routines", () => {
  const routine: Routine = {
    speed: 30,
    steps: [{ hour: 6, station: "a" }, { hour: 20, station: "home" }],
    weekly: { 6: [{ hour: 8, station: "b" }, { hour: 20, station: "home" }] },
    rainy: [{ hour: 7, station: "c" }, { hour: 20, station: "home" }],
  };

  it("keeps the rain steps on a rainy day, over the weekday", () => {
    expect(stepsFor(routine, 6, true)).toBe(routine.rainy);
    expect(stepsFor(routine, 2, true)).toBe(routine.rainy);
  });

  it("keeps the usual day when dry, or with no rain variant", () => {
    expect(stepsFor(routine, 2, false)).toBe(routine.steps);
    expect(stepsFor(routine, 6, false)).toBe(routine.weekly?.[6]);
    expect(stepsFor({ ...routine, rainy: undefined }, 2, true)).toBe(routine.steps);
  });

  it("ignores rain with no day given, as the pinned clock plans", () => {
    expect(stepsFor(routine, undefined, true)).toBe(routine.steps);
  });

  it("gives Ray, Pierre and Ivy a rain day that ends where their usual day does", () => {
    for (const schedule of [scheduleFor(null), scheduleFor({ tx: 18, ty: 10 })]) {
      for (const name of ["ray", "pierre", "ivy"]) {
        const r = schedule.routines[name];
        expect(r.rainy, name).toBeDefined();
        const lastOf = (steps: Routine["steps"]) => [...steps].sort((x, y) => x.hour - y.hour).at(-1)?.station;
        expect(lastOf(r.rainy ?? []), name).toBe(lastOf(r.steps));
        for (const step of r.rainy ?? []) expect(schedule.stations[step.station], `${name} ${step.station}`).toBeDefined();
      }
    }
  });

  it("keeps Ray under a roof in the rain, apart from feeding the hens", () => {
    const stations = (NPC_ROUTINES.ray.rainy ?? []).map((step) => step.station);
    expect(stations).not.toContain("ray-well");
    expect(stations).toContain("ray-hens");
    expect(NPC_STATIONS["ray-counter"].area).toBe("barn");
  });

  it("thins a wet market day: the crowd keeps its ordinary day, the stall keepers keep the stalls", () => {
    for (const name of ["gemma", "kiko", "yusuf"]) {
      const r = NPC_ROUTINES[name];
      expect(stepsFor(r, 6, true), name).toBe(r.steps);
      expect(stepsFor(r, 6, false), name).not.toBe(r.steps);
    }
    expect(NPC_ROUTINES.cora.rainy).toBeUndefined();
    expect(NPC_ROUTINES.hank.rainy).toBeUndefined();
  });

  it("still sends the churchgoers to church in the rain", () => {
    expect(stepsFor(NPC_ROUTINES.elsie, 0, true)).toBe(NPC_ROUTINES.elsie.weekly?.[0]);
  });
});

describe("rain talk", () => {
  it("talks about the sky in the rain only with rain lines", () => {
    const dry = new Set(allLines().filter((line) => line.topic === "sky").map((line) => line.text));
    const drySky = ["Clear sky. Good for the hay.", "Clear day. Perfect for measuring.", "Nice light. Tomatoes love this."];
    let rainyTalk = 0;
    for (let seed = 1; seed < 300; seed += 1) {
      const chat = composeChat("ray", "ivy", 10, seededRandom(seed), undefined, true);
      if (chat?.topic !== "sky") continue;
      rainyTalk += 1;
      for (const line of chat.lines) expect(drySky).not.toContain(line.text);
    }
    expect(rainyTalk).toBeGreaterThan(0);
    expect(dry.size).toBeGreaterThan(0);
  });

  it("still talks about the sky on a dry day", () => {
    const topics = new Set(Array.from({ length: 300 }, (_, seed) => composeChat("ray", "ivy", 10, seededRandom(seed + 1), undefined, false)?.topic));
    expect(topics.has("sky")).toBe(true);
  });

  it("keeps dry-day lines out of the town's talk on a rainy day", () => {
    const t = new TownTalk(seededRandom(7));
    const moment = (hour: number): Moment => ({ hour, day: 3, nearby: [], farmerNear: false, metToday: 0, rainy: true });
    for (let i = 0; i < 400; i += 1) {
      const hour = [6, 9, 12, 15, 19][i % 5];
      const said = [
        ...(t.chat("mabel", "lena", moment(hour))?.lines.map((line) => line.text) ?? []),
        ...t.greeting("mabel", "lena", moment(hour)).map((line) => line.text),
      ];
      for (const text of said) {
        for (const dry of DRY_ONLY) expect(text).not.toContain(dry);
        expect(text).not.toContain("Lovely out");
      }
    }
  });
});
