import { describe, expect, it } from "vitest";

import { ENERGY_REGEN_CAP } from "./energy";
import {
  BERRY_ENERGY,
  FORAGE_BERRIES_PER_PICK,
  FORAGE_REGROW_MS,
  forageEnergyGain,
  freshForageNodeState,
  isForageNodeReady,
  pickForageNode,
  type ForageNodeState,
} from "./forage";

const NOW = new Date("2026-09-21T12:00:00.000Z");

describe("what berries give", () => {
  it("gives a pick's worth of energy to a tired farmer", () => {
    expect(forageEnergyGain(10)).toBe(FORAGE_BERRIES_PER_PICK * BERRY_ENERGY);
  });

  it("never lifts energy past the regen cap, so cooked food still matters", () => {
    expect(forageEnergyGain(ENERGY_REGEN_CAP - 3)).toBe(3);
    expect(forageEnergyGain(ENERGY_REGEN_CAP)).toBe(0);
    expect(forageEnergyGain(90)).toBe(0);
  });
});

describe("picking", () => {
  it("counts the pick and starts the regrow clock", () => {
    const picked = pickForageNode(freshForageNodeState(), NOW);
    expect(picked?.nextState).toEqual({ picks: 1, pickedAt: NOW.toISOString() });
  });

  it("refuses a bush picked a moment ago", () => {
    const justPicked: ForageNodeState = { picks: 1, pickedAt: NOW.toISOString() };
    expect(pickForageNode(justPicked, NOW)).toBeNull();
    const soon = new Date(NOW.getTime() + FORAGE_REGROW_MS - 1);
    expect(pickForageNode(justPicked, soon)).toBeNull();
  });

  it("bears berries again once the regrow window has run out", () => {
    const justPicked: ForageNodeState = { picks: 1, pickedAt: NOW.toISOString() };
    const later = new Date(NOW.getTime() + FORAGE_REGROW_MS);
    expect(isForageNodeReady(justPicked, later)).toBe(true);
    expect(pickForageNode(justPicked, later)).not.toBeNull();
  });

  it("treats an unparseable timestamp as ready rather than stranding the bush", () => {
    expect(isForageNodeReady({ picks: 1, pickedAt: "not a date" }, NOW)).toBe(true);
  });
});

