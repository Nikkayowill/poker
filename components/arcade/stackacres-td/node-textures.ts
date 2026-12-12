import type Phaser from "phaser";
import { CHUNK_ART, PICKED_ART } from "@/lib/stackacres-td/gather-nodes";

/** Paints the hand-drawn pieces once: a picked-over bush, and the chunks a tree or boulder breaks into. */
export function drawNodeTextures(textures: Phaser.Textures.TextureManager): void {
  for (const { texture, rows, colors } of [PICKED_ART, ...Object.values(CHUNK_ART)]) {
    if (textures.exists(texture)) continue;
    const canvas = textures.createCanvas(texture, rows[0].length, rows.length);
    if (!canvas) continue;
    const ctx = canvas.getContext();
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const colour = colors[row[x]];
        if (!colour) continue;
        ctx.fillStyle = colour;
        ctx.fillRect(x, y, 1, 1);
      }
    });
    canvas.refresh();
  }
}
