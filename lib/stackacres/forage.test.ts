import { describe, expect, it } from "vitest";

import { ENERGY_REGEN_CAP } from "./energy";
import {
  BERRY_ENERGY,
  FORAGE_BERRIES_PER_PICK,
  FORAGE_NODE_IDS,
  FORAGE_REGROW_MS,
  forageEnergyGain,
  forageNodeSnapshot,
  freshForageNodeState,
  isForageNodeId,
  isForageNodeReady,
  pickForageNode,
  type ForageNodeState,
} from "./forage";

const NOW = new Date("2026-09-21T12:00:00.000Z");

describe("forage nodes", () => {
  it("only knows the four Homestead bushes", () => {
    expect(FORAGE_NODE_IDS).toHaveLength(4);
    expect(isForageNodeId("homestead-1")).toBe(true);
    expect(isForageNodeId("homestead-9")).toBe(false);
    expect(isForageNodeId("tree:homestead-1")).toBe(false);
  });
});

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
  it("eats the berries on the bush", () => {
    const state: ForageNodeState = { picks: 2, pickedAt: null };
    expect(pickForageNode(state, NOW)?.berries).toBe(FORAGE_BERRIES_PER_PICK);
  });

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
    // Same call `isWoodNodeChoppable` makes on an unreadable `felledAt`: a
    // row nobody can date is worked, not locked away forever.
    expect(isForageNodeReady({ picks: 1, pickedAt: "not a date" }, NOW)).toBe(true);
  });
});

describe("snapshots", () => {
  it("reports an untouched bush as ready with no respawn clock", () => {
    expect(forageNodeSnapshot("homestead-2", freshForageNodeState(), NOW)).toEqual({
      nodeId: "homestead-2",
      ready: true,
      respawnProgress: null,
    });
  });

  it("reports how far a picked bush has come back", () => {
    const picked: ForageNodeState = { picks: 1, pickedAt: NOW.toISOString() };
    const halfway = new Date(NOW.getTime() + FORAGE_REGROW_MS / 2);
    const snapshot = forageNodeSnapshot("homestead-2", picked, halfway);
    expect(snapshot.ready).toBe(false);
    expect(snapshot.respawnProgress).toBeCloseTo(0.5);
  });
});
