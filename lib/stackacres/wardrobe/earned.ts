/**
 * Wardrobe pieces handed out by Town Revival (lib/stackacres/revival.ts): finish a stage and the piece is yours.
 *
 * Three of these are also sold for Gold; earning one simply means you never have to buy it. The gas mask is the
 * one piece that is only ever earned (its catalogue entry carries `earned: true`). A stage never goes back, so
 * an earned piece is never taken away.
 *
 * Which piece goes with which stage is Kayo's call to change; this is Claude's first pick.
 */

import type { InstitutionId } from "../institutions";
import type { RevivalStages } from "../revival";
import { wardrobeCosmeticId } from "./look";

export interface EarnedPiece {
  readonly institution: InstitutionId;
  readonly stage: number;
}

export const EARNED_PIECES: Readonly<Record<string, EarnedPiece>> = {
  "outfit-vest": { institution: "grocery", stage: 1 },
  "outfit-laborer": { institution: "shelter", stage: 2 },
  "hat-bamboo-hat": { institution: "gym", stage: 2 },
  "hat-gas-mask": { institution: "safety", stage: 2 },
};

/** The pieces these stages have earned, as the same `farmer:<item>` ids a bought piece is owned under. */
export function earnedCosmetics(stages: RevivalStages): string[] {
  return Object.entries(EARNED_PIECES)
    .filter(([, piece]) => stages[piece.institution] >= piece.stage)
    .map(([item]) => wardrobeCosmeticId(item));
}
