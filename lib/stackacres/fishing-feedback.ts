import { DEPTH_LABEL, type FishingDepth } from "./fishing";
import { FISH_MARKER_SPAN, type FishingGaugeState } from "./fishing-gauge";
import { onFeedingSpot, SIGNS, type FeedingSpot } from "./fishing-trips";
import type { FishingGear } from "./toolbelt";

export type FightInterruption = "left" | "frame" | "input" | "cancelled";

export interface FishingMiss {
  gear: FishingGear;
  title: string;
  hint: string | null;
  pulls?: string;
}

/** The last pull is recorded at release. The net can sink a long way before the clock runs out. */
export function escapeFeedback(state: FishingGaugeState, interruption?: FightInterruption): FishingMiss {
  const { net } = state;
  if (interruption) {
    const hint = {
      left: null,
      frame: "The game paused during this fight.",
      input: "A control responded late during this fight.",
      cancelled: "The hold was interrupted.",
    }[interruption];
    return { gear: net ? "net" : "rod", title: interruption === "left" ? "Cast ended" : "Fish got away", hint };
  }
  if (!net) {
    const above = state.fishPos + FISH_MARKER_SPAN / 2 > state.barPos + state.barSpan / 2;
    return {
      gear: "rod",
      title: "Fish got away",
      hint: above
        ? "The fish was higher. Hold to lift the gold box."
        : "The fish was lower. Let go to drop the gold box.",
    };
  }

  const pulls = `${net.pulls}/${net.needed} pulls`;
  if (net.lastMiss) {
    const hint = {
      short: "That tap was too quick. Hold until the net turns gold, then release.",
      low: "The net was too low. Lift until the mesh turns gold, then release.",
      high: "The net rose past the fish. Release as soon as the mesh turns gold.",
    }[net.lastMiss];
    return { gear: "net", title: "Last pull missed", hint, pulls };
  }
  return {
    gear: "net",
    title: "Time ran out",
    hint: net.pulls
      ? "Lift again after each pull. Release on gold until all pulls are done."
      : "Hold to lift the net, then let go when the mesh turns gold.",
    pulls,
  };
}

/** A missed feeding bonus is separate from winning the fight. Only coach depth when distance was right. */
export function depthTip(spot: FeedingSpot, depth: FishingDepth, power: number): string | null {
  if (depth === spot.depth || !onFeedingSpot(spot, spot.depth, power)) return null;
  return `${SIGNS[spot.depth]}? Try ${DEPTH_LABEL[spot.depth]} in the fishing kit.`;
}
