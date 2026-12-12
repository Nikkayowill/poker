/** Which trees, boulders and bushes are spent, when they grow back, and the pixels a picked bush and the chunks use. */

import { REGROW_MS as STONE_REGROW_MS, type StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import { WOOD_RESPAWN_MS, type WoodNodeSnapshot } from "@/lib/stackacres/wood";
import { FORAGE_REGROW_MS, type ForageNodeSnapshot } from "@/lib/stackacres/forage";

export type GatherKind = "tree" | "stone" | "forage";

/** A spent node, named by its map tag (`tree:homestead-1`, `stone:mine-1`). */
export interface SpentNode {
  tag: string;
  /** Epoch ms it stands again. */
  regrowAt: number;
}

interface NodeSnapshot {
  readonly nodeId: string;
  readonly ready: boolean;
  readonly respawnProgress: number | null;
}

function spent(nodes: readonly NodeSnapshot[], nowMs: number, regrowMs: number, tagOf: (nodeId: string) => string): SpentNode[] {
  const out: SpentNode[] = [];
  for (const node of nodes) {
    if (node.ready) continue;
    const progress = Math.min(1, Math.max(0, node.respawnProgress ?? 0));
    out.push({ tag: tagOf(node.nodeId), regrowAt: nowMs + (1 - progress) * regrowMs });
  }
  return out;
}

/** Every tree that can't be chopped yet is gone from its spot. `nowMs` is when the snapshot was read. */
export function spentTrees(nodes: readonly WoodNodeSnapshot[], nowMs: number): SpentNode[] {
  return spent(nodes, nowMs, WOOD_RESPAWN_MS, (id) => `tree:${id}`);
}

/** Every boulder that can't be mined yet is gone from its spot. Stone ids already carry their `stone:` prefix. */
export function spentStones(nodes: readonly StoneNodeSnapshot[], nowMs: number): SpentNode[] {
  return spent(nodes, nowMs, STONE_REGROW_MS, (id) => id);
}

/** Every bush that can't be picked yet is a picked-over stub. */
export function spentForage(nodes: readonly ForageNodeSnapshot[], nowMs: number): SpentNode[] {
  return spent(nodes, nowMs, FORAGE_REGROW_MS, (id) => `forage:${id}`);
}

/** What a prop tag names on the map, or null for any other tag. */
export function gatherKindOfTag(tag: string | undefined): GatherKind | null {
  if (tag?.startsWith("tree:") && tag.length > "tree:".length) return "tree";
  if (tag?.startsWith("stone:") && tag.length > "stone:".length) return "stone";
  if (tag?.startsWith("forage:") && tag.length > "forage:".length) return "forage";
  return null;
}

export interface NodeArt {
  /** Texture key the scene draws it under. */
  texture: string;
  colors: Readonly<Record<string, string>>;
  /** Rows of pixels; `.` is empty. The bottom middle sits on the node's base point. */
  rows: readonly string[];
}

/** Colours taken from the Homestead tree trunk. */
const WOOD_COLORS = { O: "#1c0c11", c: "#c9b58a", r: "#c79553", l: "#ae6b33", m: "#7f3c26", d: "#4e1c1c" } as const;

/** Colours taken from the Mine boulder. */
const STONE_COLORS = { O: "#19181b", h: "#9b96a7", m: "#514e5c", d: "#3f3d47" } as const;

/** A bush picked back to its base: the same greens the Homestead's own
 *  bushes are drawn in (sampled from `p130_0` in
 *  public/stackacres-td/areas/homestead/props.png), with three bare stems
 *  left standing where the seed heads were. Hand-drawn rather than swapped
 *  for one of the atlas's berry-less bush frames: those are drawn from
 *  different seeds, so swapping one in would change the bush's silhouette
 *  as well as its berries. */
export const PICKED_ART: NodeArt = {
  texture: "picked",
  colors: { O: "#112e1d", l: "#1f6c1f", m: "#449328", h: "#5ba52f", d: "#74b437", c: "#b8c94c" },
  rows: [
    "...c...c...c..",
    "...O...O...O..",
    ".OOlmmllmmlOO.",
    "OlmmhhddhhmmlO",
    "OlmhddddddhmlO",
    "OllmmhhhhmmllO",
    ".OOOOOOOOOOOO.",
  ],
};

/** A chunk of a felled tree lying on the ground (lib/stackacres-td/chunks.ts):
 *  a short log, end grain to the left, in the trunk's colours. */
export const WOOD_CHUNK_ART: NodeArt = {
  texture: "chunk-wood",
  colors: WOOD_COLORS,
  rows: [
    ".OOOOOOO.",
    "OccOllllO",
    "OcrOlmmmO",
    "OrcOmmmdO",
    "OccOmdddO",
    ".OOOOOOO.",
  ],
};

/** A chunk of broken rock, in the boulder's colours. */
export const STONE_CHUNK_ART: NodeArt = {
  texture: "chunk-stone",
  colors: STONE_COLORS,
  rows: [
    "..OOO..",
    ".OhhmO.",
    "OhmmddO",
    "OmmdddO",
    ".OOOOO.",
  ],
};

export const CHUNK_ART: Readonly<Record<"wood" | "stone", NodeArt>> = {
  wood: WOOD_CHUNK_ART,
  stone: STONE_CHUNK_ART,
};

/** What a regrowing node looks like `progress` (0..1) of the way through its comeback.
 *  A tree comes back as a small sapling that grows to full size; a boulder just fades in. */
export interface RegrowLook {
  /** Multiple of the node's full size. */
  scale: number;
  alpha: number;
}

/** How big a returning tree starts, as a fraction of full size. */
export const SAPLING_SCALE = 0.35;
/** How long a returning tree takes to reach full size. */
export const SAPLING_GROW_MS = 6000;
/** How long a returning boulder takes to fade in. */
export const BOULDER_FADE_MS = 1200;

export function regrowLook(kind: "tree" | "stone", progress: number): RegrowLook {
  const p = Math.min(1, Math.max(0, progress));
  if (kind === "stone") return { scale: 1, alpha: p };
  const eased = p * (2 - p);
  return { scale: SAPLING_SCALE + (1 - SAPLING_SCALE) * eased, alpha: Math.min(1, p * 4) };
}

/** How long the comeback of this kind takes. */
export function regrowMs(kind: "tree" | "stone"): number {
  return kind === "tree" ? SAPLING_GROW_MS : BOULDER_FADE_MS;
}
