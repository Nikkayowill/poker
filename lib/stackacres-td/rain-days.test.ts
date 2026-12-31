import { describe, expect, it } from "vitest";
import { stepsFor, type Routine } from "./npc-routine";
import { NPC_ROUTINES } from "./npc-schedules";
import { FRESH_REVIVAL } from "@/lib/stackacres/revival";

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

  it("thins a wet market day: the crowd keeps its ordinary day, the stall keepers keep the stalls", () => {
    for (const name of ["gemma", "kiko", "yusuf"]) {
      const r = NPC_ROUTINES[name];
      expect(stepsFor(r, 6, true), name).toBe(r.steps);
      expect(stepsFor(r, 6, false), name).not.toBe(r.steps);
    }
    expect(NPC_ROUTINES.cora.rainy).toBeUndefined();
    expect(NPC_ROUTINES.hank.rainy).toBeUndefined();
  });
});

describe("a day changed by someone's own story", () => {
  it("starts with the chapter that changes it, and still goes to church on a Sunday", () => {
    const elsie = NPC_ROUTINES.elsie;
    expect(stepsFor(elsie, 2, false, undefined, 3)).toBe(elsie.steps);
    expect(stepsFor(elsie, 2, false, undefined, 4)).toBe(elsie.settled?.steps);
    const sunday = stepsFor(elsie, 0, false, undefined, 4).map((step) => step.station);
    expect(sunday[0]).toBe("elsie-pitch");
    expect(sunday).toContain("elsie-church-90");
    expect(sunday.at(-1)).toBe("elsie-home");
  });

  it("holds on market day, at a gathering and in the rain, along with whatever a repair changed", () => {
    const { maya, yusuf } = NPC_ROUTINES;
    const at = (steps: { hour: number; station: string }[]) => steps.map((step) => `${step.hour} ${step.station}`);
    // Mateo is in after the first bake, whatever the day.
    for (const [day, rainy] of [[6, false], [41, false], [6, true], [3, true]] as const) expect(at(stepsFor(maya, day, rainy, undefined, 4))[0], `day ${day}`).toBe("7.5 maya-bakery");
    expect(at(stepsFor(maya, 6, false, undefined, 4))).toContain("10 maya-stalls-96");
    expect(at(stepsFor(maya, 41, false, undefined, 4)).at(-1)).toBe("21 maya-home");
    // The station gives Yusuf his mornings and his story gives him the quay. He keeps both, in the wet as well.
    const safe = { ...FRESH_REVIVAL, safety: 2 };
    for (const rainy of [false, true]) {
      const day = at(stepsFor(yusuf, 3, rainy, safe, 4));
      expect(day).toEqual(expect.arrayContaining(["7 yusuf-firehall", "15 yusuf-quay", "16.25 yusuf-bench"]));
    }
    expect(at(stepsFor(yusuf, 6, false, safe, 4))[0]).toBe("7 yusuf-firehall");
    expect(at(stepsFor(yusuf, 6, true, safe, 0))[0]).toBe("7 yusuf-firehall");
  });

  it("keeps to her own spot on a day she also walks out to the farm", () => {
    const elsie = NPC_ROUTINES.elsie;
    const day = stepsFor(elsie, 2, false, undefined, 4, true).map((step) => step.station);
    expect(day).toContain("elsie-visit");
    expect(day).toContain(elsie.settled!.steps[0].station);
    expect(stepsFor(elsie, 2, false, undefined, 0, true).map((step) => step.station)).not.toContain(elsie.settled!.steps[0].station);
  });

  it("puts a gathering off for everyone when it rains, rainy day of their own or not", () => {
    for (const [name, routine] of Object.entries(NPC_ROUTINES)) {
      const wet = stepsFor(routine, 41, true).map((step) => step.station);
      expect(wet.some((station) => station.includes("-gathering-")), name).toBe(false);
      expect(stepsFor(routine, 41, false).some((step) => step.station.includes("-gathering-")), name).toBe(true);
    }
  });
});
