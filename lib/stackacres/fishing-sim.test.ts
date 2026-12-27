import { expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { FISH_SPECIES, fishRarity, type FishSpecies } from "./fishing";
import { createFishingGaugeState, netReady, pullNet, stepFishingGauge } from "./fishing-gauge";

/** Lift again as soon as the rim reopens. Respond to a gold rim or an overshoot after a human-sized delay. */
function winRate(species: FishSpecies, reactionFrames: number): number {
  let wins = 0;
  for (let seed = 0; seed < 50; seed++) {
    const random = mulberry32(seed);
    let state = createFishingGaugeState(species, random, 0, "net");
    let pending = 0;
    while (state.phase === "playing" && state.elapsedMs < 15000) {
      state = stepFishingGauge(state, 16, true, random);
      if (!pending && (netReady(state) || state.barPos > state.fishPos + 0.04)) pending = reactionFrames;
      if (pending && --pending === 0) state = pullNet(state);
    }
    if (state.phase === "landed") wins++;
  }
  return wins / 50;
}

it("gives newcomers forgiving common fish and rewards faster releases on legendary fish", () => {
  for (const species of FISH_SPECIES) {
    const rate = winRate(species, 11);
    expect(rate, species).toBeGreaterThanOrEqual(0.5);
    if (fishRarity(species) === "common") expect(winRate(species, 14), species).toBeGreaterThanOrEqual(0.9);
    if (fishRarity(species) === "legendary") {
      expect(rate, species).toBeLessThan(1);
      expect(winRate(species, 14), species).toBeLessThan(rate);
    }
  }
});
