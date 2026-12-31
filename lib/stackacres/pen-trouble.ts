/** Why an animal might not be there in the morning, said before it goes. The rule itself is ./herd-risk.ts. */
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { GUARD_DOG_RANGE, type Square } from "./guard-dog";
import { isPlaced, type HerdUnit } from "./herd";
import { CROWDED_RISK, OPEN_RISK, PEN_TILE_CAP, herdRisk, herdShelter, penOf } from "./herd-risk";

export type PenTrouble =
  | { readonly kind: "open" }
  /** Closed all round, but past the size that counts as a pen. */
  | { readonly kind: "big"; readonly squares: number }
  | { readonly kind: "crowded"; readonly squares: number };

/** Past this many squares a fence is not what is holding the ground in. */
const LOOKS_AS_FAR_AS = 400;

/** Whether a night could take it. Cheap: it looks no further than a pen can be wide. */
export function atRisk(unit: HerdUnit, fences: ReadonlySet<string>, herd: readonly HerdUnit[], dogs: readonly Square[]): boolean {
  if (!isPlaced(unit) || (unit.mapTx as number) >= FAR_FIELD_MAP_X) return false;
  return herdRisk(herdShelter(unit, fences, herd, dogs)) > 0;
}

export function penTrouble(
  unit: HerdUnit,
  fences: ReadonlySet<string>,
  herd: readonly HerdUnit[],
  dogs: readonly Square[],
): PenTrouble | null {
  if (!atRisk(unit, fences, herd, dogs)) return null;
  const ground = penOf(unit.mapTx as number, unit.mapTy as number, fences, LOOKS_AS_FAR_AS);
  if (!ground) return { kind: "open" };
  return { kind: ground.size > PEN_TILE_CAP ? "big" : "crowded", squares: ground.size };
}

const oddsOf = (risk: number) => `1 real night in ${Math.round(1 / risk)}`;

export function penTroubleLine(trouble: PenTrouble): string {
  switch (trouble.kind) {
    case "open":
      return `No closed fence round it, so it may be gone ${oddsOf(OPEN_RISK)}. Close the pen, or keep a guard dog within ${GUARD_DOG_RANGE} squares.`;
    case "big":
      return `Its pen is ${trouble.squares} squares, too big to hold it. Fence it into ${PEN_TILE_CAP} or fewer, or it may be gone ${oddsOf(OPEN_RISK)}.`;
    case "crowded":
      return `Its pen is crowded, so it may be gone ${oddsOf(CROWDED_RISK)}. Give each animal 2 squares.`;
  }
}
