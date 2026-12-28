/** What a repair gives, read off the rules that give it, so the repair sheet can't promise anything else. */

import { GYM_STATIONS } from "./fitness";
import { INSTITUTION_IDS, INSTITUTION_LABELS, type InstitutionId } from "./institutions";
import { REVIVAL_MAX_STAGE, REVIVAL_STAGES } from "./revival";
import { WARDROBE_CATALOGUE } from "./wardrobe/catalogue";
import { EARNED_PIECES } from "./wardrobe/earned";
import { wardrobeItem } from "./wardrobe/look";

const LOOKS: Readonly<Record<InstitutionId, string>> = {
  shelter: "The chapel fixed up, for everyone in town to see",
  grocery: "The Market's front fixed up, for everyone in town to see",
  gym: "The gym's front fixed up, for everyone in town to see",
  safety: "The station's front fixed up, for everyone in town to see",
};

export function repairGives(institution: InstitutionId, stage: number): readonly string[] {
  const gives: string[] = [];
  if (institution === "shelter" && stage === 1) gives.push("City homes you can buy as affordable housing");
  if (institution === "gym") {
    for (const station of Object.values(GYM_STATIONS)) if (station.stage === stage) gives.push(`The ${station.label} to train on`);
  }
  for (const [id, piece] of Object.entries(EARNED_PIECES)) {
    const item = piece.institution === institution && piece.stage === stage ? wardrobeItem(WARDROBE_CATALOGUE, id) : null;
    if (item) gives.push(`${item.label} for your wardrobe`);
  }
  for (const other of INSTITUTION_IDS) {
    REVIVAL_STAGES[other].forEach(({ gate }, index) => {
      if (gate.kind !== "stage" || gate.of !== institution || gate.atLeast !== stage) return;
      gives.push(index === 0 ? `Repairs can start at the ${INSTITUTION_LABELS[other]}` : `Stage ${index + 1} of the ${INSTITUTION_LABELS[other]}`);
    });
  }
  if (gives.length === 0 || stage === REVIVAL_MAX_STAGE) gives.push(LOOKS[institution]);
  return gives;
}
