import { describe, expect, it } from "vitest";
import cityArea from "@/public/stackacres-td/areas/city/area.json";
import cityAtlas from "@/public/stackacres-td/areas/city/props.json";
import { INSTITUTION_IDS } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, REVIVAL_MAX_STAGE, revivalGateShows, type RevivalGate } from "@/lib/stackacres/revival";
import { stepsFor } from "./npc-routine";
import { NPC_ROUTINES } from "./npc-schedules";

type Prop = { frame: string; blocks: unknown[]; revival?: RevivalGate };
const staged = (cityArea.props as Prop[]).filter((prop) => prop.revival);

describe("the City's Town Revival props", () => {
  it("dresses every institution at every stage", () => {
    for (const institution of INSTITUTION_IDS) {
      for (let stage = 0; stage <= REVIVAL_MAX_STAGE; stage += 1) {
        const shown = staged.filter((prop) => prop.revival!.institution === institution && revivalGateShows(prop.revival!, { ...FRESH_REVIVAL, [institution]: stage }));
        expect(shown.length, `${institution} at stage ${stage}`).toBeGreaterThan(0);
      }
    }
  });

  it("never blocks anyone, so a stage changing never moves where people can walk", () => {
    for (const prop of staged) expect(prop.blocks).toEqual([]);
  });

  it("draws every one from the City's own props sheet", () => {
    const frames = cityAtlas.frames as Record<string, unknown>;
    for (const prop of staged) expect(frames[prop.frame], prop.frame).toBeDefined();
  });

  it("clears the run-down look at stage 1", () => {
    const runDown = staged.filter((prop) => prop.revival!.from === 0);
    expect(runDown.length).toBeGreaterThan(0);
    for (const prop of runDown) expect(revivalGateShows(prop.revival!, { ...FRESH_REVIVAL, [prop.revival!.institution]: 1 })).toBe(false);
  });
});

describe("townsfolk days that follow Town Revival", () => {
  it("sends Kito to the gym once it is open, and not before", () => {
    const kiko = NPC_ROUTINES.kiko;
    const usual = stepsFor(kiko, 2, false, FRESH_REVIVAL);
    const opened = stepsFor(kiko, 2, false, { ...FRESH_REVIVAL, gym: 1 });
    expect(usual.some((step) => step.station.includes("gym"))).toBe(false);
    expect(opened.some((step) => step.station.includes("gym"))).toBe(true);
  });

  it("keeps the weekday and the rain ahead of a revival day", () => {
    const kiko = NPC_ROUTINES.kiko;
    const restored = { ...FRESH_REVIVAL, gym: 3 };
    expect(stepsFor(kiko, 6, false, restored)).toBe(kiko.weekly?.[6]);
  });

  it("ends every revival day where the usual day ends", () => {
    for (const [name, routine] of Object.entries(NPC_ROUTINES)) {
      const last = (steps: { hour: number; station: string }[]) => [...steps].sort((a, b) => a.hour - b.hour).at(-1)?.station;
      for (const variant of routine.revived ?? []) expect(last(variant.steps), name).toBe(last(routine.steps));
    }
  });

  it("takes Ray to the choir on church day", () => {
    expect(stepsFor(NPC_ROUTINES.ray, 0).some((step) => step.station === "ray-church")).toBe(true);
    expect(stepsFor(NPC_ROUTINES.ray, 2).some((step) => step.station === "ray-church")).toBe(false);
  });
});
