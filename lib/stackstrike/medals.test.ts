import { describe, expect, it } from "vitest";
import { earnedMedals, MEDALS, medalById, mergeMedals } from "./medals";
import { createState } from "./sim";

describe("the medal list", () => {
  it("has unique ids, a name and a line for each", () => {
    expect(new Set(MEDALS.map((medal) => medal.id)).size).toBe(MEDALS.length);
    for (const medal of MEDALS) {
      expect(medal.name.length, medal.id).toBeGreaterThan(2);
      expect(medal.blurb.length, medal.id).toBeGreaterThan(4);
      expect(medalById(medal.id)).toBe(medal);
    }
  });

  it("starts a fresh run with none earned", () => {
    expect(earnedMedals(createState(1))).toEqual([]);
  });

  it("earns each one from the run's own numbers", () => {
    const state = createState(1);
    state.wave.number = 10;
    state.stats.meleeKills = 10;
    state.stats.bestFlawless = 3;
    state.stats.packed = true;
    state.players[0].perks = ["health", "reload", "tap"];
    expect(earnedMedals(state)).toEqual(["round5", "round10", "knife", "flawless", "chopped", "perks"]);
    state.logs = (state.arena.logs ?? []).map((log) => log.id);
    state.status = "won";
    expect(earnedMedals(state)).toContain("reader");
    expect(earnedMedals(state)).toContain("escape");
  });

  it("merges without repeats and keeps what it does not know", () => {
    expect(mergeMedals(["old", "knife"], ["knife", "round5"])).toEqual(["old", "knife", "round5"]);
  });
});
