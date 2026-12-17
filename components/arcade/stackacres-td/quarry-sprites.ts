/**
 * The Deep Woods' animals, as small pixel grids drawn to a canvas texture
 * once and reused. Side views facing right, the same string-grid style
 * art/stackacres-td/areas/rig/creatures.py uses for the rest of the map's
 * wildlife. Drawn at about twice the old size, with a light, a mid and a
 * shade tone on each coat, so they hold up at the width the hunt scene shows them.
 */

import type * as Phaser from "phaser";
import type { QuarrySpecies } from "@/lib/stackacres/hunting";

const PALETTE: Readonly<Record<string, string>> = {
  B: "#efe3bd",
  D: "#6e4a2a",
  E: "#14100c",
  G: "#6c5f52",
  I: "#e9e0c8",
  K: "#2a1c14",
  L: "#e6cf9e",
  N: "#2a1c14",
  P: "#d98f90",
  R: "#cfa07e",
  S: "#c4a878",
  T: "#a9773f",
  U: "#d29a58",
  V: "#8d7d6c",
  W: "#f6f0de",
  b: "#b79b69",
  g: "#4c4137",
  h: "#f7e6c4",
};
const OUTLINE = "#2a1c14";

const GRIDS: Readonly<Record<QuarrySpecies, readonly string[]>> = {
  deer: [
    "...........................B.BBB.b.b....",
    "...........................BBBB.bbbb....",
    ".......................T.....BB.bb......",
    "........................T.T.UUT.TPT.....",
    ".........................TPTUUUTT.T.....",
    "...........................TUUUETTT.....",
    "..........................TTTTDTTTTTT...",
    ".........................UUTTDTTTTTTTLN.",
    "........................UUTTTTTTTTLLLLN.",
    ".......................UUTTT..LLLLLLLL..",
    "......................UUUTT...LLLLLL....",
    "..WW.....UUUUUUUUUUUTTTTLLL.............",
    ".WWW...TTUUUUUUUUUUUUUUTLLL.............",
    "..WWWTTTUUUUUUUUUUUUUUUTTL..............",
    "...WWDUUUUUUUUUTTTTTTTTDDD..............",
    "....DDDDDTTTTTTTTTTTTTTDDD..............",
    ".....TTTTLDDLLLLLLLDDTTTT...............",
    ".....TTTTSDDSSSSSSSDDTTTT...............",
    ".....TTTT.DD.......DDTTTT...............",
    ".....TTTT.DD.......DDTTTT...............",
    ".....DTT..DD.......DD.TTD...............",
    ".....DTT..DD.......DD.TT................",
    "......TT..DD.......DD.TT................",
    "......TT..DD.......DD.TT................",
    "......TT..DD.......DD.TT................",
    "......TT..DD.......DD.TT................",
    "......TT..DD.......DD.TT................",
    "......TT..DD.......DD.TT................",
    "......TT..DD.......DD.TT................",
    "......KK..KK.......KK.KK................",
  ],
  rabbit: [
    "...........UT.TT..",
    "...........TP.TP..",
    "...........TP.TP..",
    "...........TT.TT..",
    "...........TUUUTT.",
    "...........TTTTEE.",
    ".W...TTTTTTTTTTThP",
    "WW.TUUUUUUTLLLLLLL",
    "WWDDDDUUUTLLL.....",
    "WWTTDDTTTTLL......",
    "..DDDDLLLLLT......",
    "....LLLLLLL.......",
    "...DDDDD..DDD.....",
    "...KKKK...KKK.....",
  ],
  boar: [
    "..........................................",
    "..........................................",
    "..................g...g...g...............",
    "..g.........g.g.g.g.g.g.g.g.g.............",
    ".g......g.g.g...GGVVVVVVVVVVG.............",
    ".g........GGGVVVVVVVVVVVVVVVGG..gg........",
    "..g...GGgVVVVVVVVVVVVVVVVVVVGGg.gPg.......",
    "....GGGVVVVVVVVVVVVVVVVVVVVGGGGGGGgG......",
    "...GGGVVVVVVVVVVVGgGGGGGGGGGGgGGVVGGGG....",
    "...GGGGGGGGGgGGGGGGGGGGgGGGGGGGGGGGEEGGR..",
    "...GGGgGGGGGGGGGGgGGGGGGGGGGgGGGGGGGGGRRN.",
    "...GGGGGGGGgGGGGGGGGGGgGGGGGGGGG.GGGGGRRN.",
    "....ggggggggggggggggggggggggggg...gggIIg..",
    "......ggggggggggggggggggggggg........I....",
    ".....DDDDD.ggg........ggg.DDDDD...........",
    ".....DDDDD.ggg........ggg.DDDDD...........",
    ".....DDDDD.ggg........ggg.DDDDD...........",
    ".....DDDDD.ggg........ggg.DDDDD...........",
    "......DDDD.ggg........ggg.DDDD............",
    "......DDDD.ggg........ggg.DDDD............",
    "......DDDD.ggg........ggg.DDDD............",
    "......DDDD.ggg........ggg.DDDD............",
    "......KKKK.KKK........KKK.KKKK............",
    "..........................................",
  ],
};

/** The animal's picture, row by row, before the outline goes on. */
export function quarryGrid(species: QuarrySpecies, frame = 0): readonly string[] {
  const rows = GRIDS[species];
  if (!frame) return rows;
  // Two extended poses and two passing poses. Pivot each leg at the
  // shoulder/hip, lifting the trailing hooves as the other pair plants.
  const top = { rabbit: 11, deer: 19, boar: 15 }[species];
  const feet = species === "boar" ? rows.length - 2 : rows.length - 1;
  const stride = [0, 1, 0, -1, 0][frame];
  const passing = frame === 2 ? 1 : frame === 4 ? -1 : 0;
  const result = rows.map((row, y) => y < top ? [...row] : Array<string>(row.length).fill("."));
  for (let y = top; y <= feet; y++) {
    const t = (y - top) / (feet - top);
    [...rows[y]].forEach((cell, x) => {
      if (cell === ".") return;
      const near = species === "rabbit" ? x < 9 : species === "boar" ? x < 10 || x >= 26 : x < 10 || x >= 22;
      const side = near ? 1 : -1;
      const swing = species === "rabbit" ? 2 : 4;
      const dx = side * Math.round(stride * swing * t + passing * Math.sin(Math.PI * t) * 1.5);
      const lift = passing === side ? Math.round(t * t * (species === "rabbit" ? 1 : 2)) : 0;
      result[y - lift][x + dx] = cell;
    });
  }
  return result.map((row) => row.join(""));
}

export function quarryTextureKey(species: QuarrySpecies): string {
  return `stackacres-quarry-${species}`;
}

/** The grid's size in pixels, outline included. */
export function quarrySize(species: QuarrySpecies): { w: number; h: number } {
  const rows = GRIDS[species];
  return { w: rows[0].length + 2, h: rows.length + 2 };
}

/** Draws the animal into a texture once; later calls are free. */
export function ensureQuarryTexture(scene: Phaser.Scene, species: QuarrySpecies, frame = 0): string {
  const key = quarryTextureKey(species) + (frame ? `-walk-${frame}` : "");
  if (scene.textures.exists(key)) return key;
  const rows = quarryGrid(species, frame);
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
