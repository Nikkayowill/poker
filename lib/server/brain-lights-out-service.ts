import "server-only";
import { randomInt } from "crypto";
import {
  brainLightsOutPayout,
  resignBrainLightsOut,
  startBrainLightsOut,
  tapBrainLightsOut,
  toBrainLightsOutSnapshot,
  type BrainLightsOutAttempt,
  type BrainLightsOutSnapshot,
} from "@/lib/arcade/brain-lights-out";
import { SoloWagerError, createSoloWagerService } from "./solo-wager-service";

export const lightsOutService = createSoloWagerService<BrainLightsOutAttempt, BrainLightsOutSnapshot>({
  game: "lights-out",
  ledgerReason: "brain_lights_out_wager",
  payoutLog: "brain-lights-out",
  openLog: "brain-lights-out",
  limitName: "Lights Out",
  notStarted: "Start a board first.",
  movedOn: "That board moved on.",
  unplayable: "That board could not be played.",
  parseTier: () => null,
  deal: (_tier, wager, now) => startBrainLightsOut((max) => randomInt(0, max), wager, now),
  resign: resignBrainLightsOut,
  payout: brainLightsOutPayout,
  snapshot: toBrainLightsOutSnapshot,
});

export async function tapLightsOut(token: string, input: { version: number; index: number }, now = new Date()) {
  return lightsOutService.move(token, input.version, now, (state) => {
    if (input.index >= state.lights.length) throw new SoloWagerError("That tile is not on this board.", 400);
    return tapBrainLightsOut(state, input.index, now);
  });
}
