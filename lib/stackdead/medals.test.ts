import { describe, expect, it } from "vitest";
import { earnedMedals, mergeMedals } from "./medals";
import { createState } from "./sim";
import { TOWN_ARENA } from "./town";

describe("the medal list", () => {
  it("earns each one from the run's own numbers", () => {
    const state = createState(1);
    state.wave.number = 10;
    state.stats.meleeKills = 10;
    state.stats.bestFlawless = 3;
    state.stats.packed = true;
    state.players[0].perks = ["health", "reload", "tap"];
    expect(earnedMedals(state)).toEqual(["round5", "round10", "knife", "flawless", "chopped", "perks"]);
    state.logs = (state.arena.logs ?? []).map((log) => log.id);
    expect(earnedMedals(state)).toContain("reader");
    expect(earnedMedals(state)).not.toContain("escape");
    state.arena = TOWN_ARENA;
    expect(earnedMedals(state)).toContain("escape");
  });

  it("merges without repeats and keeps what it does not know", () => {
    expect(mergeMedals(["old", "knife"], ["knife", "round5"])).toEqual(["old", "knife", "round5"]);
  });
});
