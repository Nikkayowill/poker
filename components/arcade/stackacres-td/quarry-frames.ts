import type Phaser from "phaser";
import { kindFor } from "@/lib/stackacres/hunt-anatomy";
import type { QuarrySpecies } from "@/lib/stackacres/hunting";
import type { SpriteKind } from "@/lib/stackacres/hunt-sprites";

/**
 * The woods' animals at map size: the same ones the scope shows close up,
 * shrunk (art/stackacres-td/hunting/pack.py). Every frame faces right with its
 * middle in the middle of the cell and its feet on the bottom edge.
 */

export const QUARRY_MAP = "hunt-quarry-map";

export type QuarryLook = "antlers" | "plain" | "young";
type QuarryAnim = "graze" | "look" | "alert" | "walk" | "run";

export function preloadQuarry(load: Phaser.Loader.LoaderPlugin): void {
  load.atlas(QUARRY_MAP, "/stackacres-td/hunting/quarry-map.png", "/stackacres-td/hunting/quarry-map.json");
}

export function quarryKind(species: QuarrySpecies, look: QuarryLook): SpriteKind {
  return kindFor(species, { young: look === "young", antlers: look === "antlers" });
}

/** The frame to show now. `ms` is time for one that stands, `covered` map px walked for one that goes. */
export function quarryFrame(kind: SpriteKind, anim: QuarryAnim, ms: number, covered: number): string {
  if (anim === "walk") return `${kind}/walk${Math.floor(covered / 5) % 4}`;
  if (anim === "run") return `${kind}/flee${Math.floor(covered / 12) % 2}`;
  // Head down it chews; head up it holds still, which is how it is read.
  if (anim === "graze") return `${kind}/graze${2 + (Math.floor(ms / 520) % 2)}`;
  return `${kind}/graze0`;
}
