import { describe, expect, it } from "vitest";
import { promptLabel, runSummary, statusParts, type RunEnd } from "./hud-text";
import { house } from "./sim/test-kit";
import { createState, type Interaction } from "./sim";

const fresh = () => createState(1, house());

describe("the status line", () => {
  it("is empty at the start of a run", () => {
    const state = fresh();
    expect(statusParts(state, state.players[0])).toEqual([]);
  });

  it("counts down power-ups, rounding up", () => {
    const state = fresh();
    state.instaLeft = 4.2;
    state.doubleLeft = 9;
    expect(statusParts(state, state.players[0])).toEqual(["INSTA-KILL 5s", "DOUBLE POINTS 9s"]);
  });

  it("follows the lockdown and names the perks held", () => {
    const state = fresh();
    state.egg.stage = "lockdown";
    state.egg.left = 30;
    state.players[0].perks = ["health", "mule"];
    const [quest, perks] = statusParts(state, state.players[0]);
    expect(quest).toBe("LOCKDOWN 30s");
    expect(perks).toContain(" · ");
  });
});

describe("the prompt", () => {
  const near = (over: Partial<Interaction>): Interaction => ({ kind: "gun", id: "g", label: "Shotgun", cost: 1500, affordable: true, pos: { x: 0, y: 0 }, ...over });

  it("asks for a tap or a key, with the price", () => {
    expect(promptLabel(near({}), false)).toBe("PRESS E · SHOTGUN  1500");
    expect(promptLabel(near({ cost: 0 }), true)).toBe("TAP USE · SHOTGUN");
  });

  it("asks to hold for the slow jobs", () => {
    expect(promptLabel(near({ kind: "repair" }), true)).toBe("HOLD USE TO REBUILD");
    expect(promptLabel(near({ kind: "revive" }), false)).toBe("HOLD E TO REVIVE");
  });
});

describe("the end of a run", () => {
  const end: RunEnd = { newBest: false, newBestScore: false, medals: [], bestWave: 7, bestScore: 900, party: false, touch: false };

  it("counts the rounds survived, not the one that ended it", () => {
    const state = fresh();
    state.wave.number = 2;
    expect(runSummary(state, end).title).toBe("YOU SURVIVED 1 ROUND");
    state.wave.number = 4;
    expect(runSummary(state, end).title).toBe("YOU SURVIVED 3 ROUNDS");
  });

  it("shows three medals and counts the rest", () => {
    const { body } = runSummary(fresh(), { ...end, newBest: true, medals: ["a", "b", "c", "d", "e"] });
    expect(body).toContain("NEW BEST ROUND!");
    expect(body).toContain("Medals: a, b, c +2 more");
    expect(body).toContain("Press R or click to try again");
  });

  it("sends a party to the exit", () => {
    expect(runSummary(fresh(), { ...end, party: true }).body).toContain("Exit to leave the party");
  });
});
