/** Wardrobe pieces handed out by Town Revival. A stage never goes back, so an earned piece is never taken away. */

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

export function earnedCosmetics(stages: RevivalStages): string[] {
  return Object.entries(EARNED_PIECES)
    .filter(([, piece]) => stages[piece.institution] >= piece.stage)
    .map(([item]) => wardrobeCosmeticId(item));
}
