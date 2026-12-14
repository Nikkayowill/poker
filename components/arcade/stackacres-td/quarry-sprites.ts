/**
 * The Deep Woods' animals, as small pixel grids drawn to a canvas texture
 * once and reused. Side views facing right, the same string-grid style
 * art/stackacres-td/areas/rig/creatures.py uses for the rest of the map's
 * wildlife. First-pass art: it reads as the right animal at a glance, and a
 * hand-drawn set can replace the grids without touching anything else.
 */

import type * as Phaser from "phaser";
import type { QuarrySpecies } from "@/lib/stackacres/hunting";

const PALETTE: Readonly<Record<string, string>> = {
  D: "#6e4a2a",
  T: "#a9773f",
  L: "#dcc08f",
  W: "#f4ecd8",
  P: "#c9777a",
  G: "#5f5247",
  B: "#e8dcb4",
  E: "#14100c",
  S: "#c9b79a",
  K: "#2a1c14",
};
const OUTLINE = "#2a1c14";

const GRIDS: Readonly<Record<QuarrySpecies, readonly string[]>> = {
  deer: [
    "..................B..B....",
    "..................BB.BB...",
    "...................BBBB...",
    "...................TTTT...",
    "..................TTTTTE..",
    "..................TTTTTTP.",
    ".................TTTTTT...",
    "................TTTTT.....",
    "...............TTTTT......",
    "....TTTTTTTTTTTTTTT.......",
    "...TTTTTTTTTTTTTTTT.......",
    "..WTTTTTTTTTTTTTTTT.......",
    "..WTTTTTTTTTTTTTTTT.......",
    "...LLLLLLLLLLLLLLL........",
    "....LLLLLLLLLLLLL.........",
    "....DD..D.......DD.D......",
    "....DD..D.......DD.D......",
    "....KK..K.......KK.K......",
  ],
  rabbit: [
    "........T.T.",
    "........T.T.",
    ".......TTTT.",
    ".......TTTTE",
    "..TTTTTTTTTP",
    ".WTTTTTTTTT.",
    ".WTTTTTTTT..",
    "..LLLLLLL...",
    "..DD...DD...",
  ],
  boar: [
    "...........G..............",
    "..........GGG.............",
    "...GGGGGGGGGGGGGG.........",
    "..GGGGGGGGGGGGGGGGG.......",
    ".GGGGGGGGGGGGGGGGGGGE.....",
    ".GGGGGGGGGGGGGGGGGGGGGS...",
    "..GGGGGGGGGGGGGGGGGGGPS...",
    "..DDDDDDDDDDDDDDDDDDBPS...",
    "...DDDDDDDDDDDDDDDD.B.....",
    "....DD..DD......DD..DD....",
    "....DD..DD......DD..DD....",
    "....KK..KK......KK..KK....",
  ],
};

export function quarryTextureKey(species: QuarrySpecies): string {
  return `stackacres-quarry-${species}`;
}

/** The grid's size in pixels, outline included. */
export function quarrySize(species: QuarrySpecies): { w: number; h: number } {
  const rows = GRIDS[species];
  return { w: rows[0].length + 2, h: rows.length + 2 };
}

/** Draws the animal into a texture once; later calls are free. */
export function ensureQuarryTexture(scene: Phaser.Scene, species: QuarrySpecies): string {
  const key = quarryTextureKey(species);
  if (scene.textures.exists(key)) return key;
  const rows = GRIDS[species];
  const { w, h } = quarrySize(species);
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) return key;
  const ctx = texture.getContext();
  const filled = new Set<string>();
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      const colour = PALETTE[cell];
      if (!colour) return;
      ctx.fillStyle = colour;
      ctx.fillRect(x + 1, y + 1, 1, 1);
      filled.add(`${x + 1},${y + 1}`);
    });
  });
  ctx.fillStyle = OUTLINE;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (filled.has(`${x},${y}`)) continue;
      const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => filled.has(`${x + dx},${y + dy}`));
      if (touches) ctx.fillRect(x, y, 1, 1);
    }
  }
  texture.refresh();
  scene.textures.get(key).setFilter(0);
  return key;
}
