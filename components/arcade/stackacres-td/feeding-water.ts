import type Phaser from "phaser4";
import type { FishingDepth } from "@/lib/stackacres/fishing";

/** Small surface disturbances at the actual landing point. No particles or timers to clean up. */
export function drawFeedingWater(g: Phaser.GameObjects.Graphics, x: number, y: number,
  depth: FishingDepth, legend: boolean, ms: number) {
  const t = (ms % 1800) / 1800;
  const light = legend ? 0xffda75 : 0xa2fff1;
  for (let i = 0; i < 2; i++) {
    const r = (t + i / 2) % 1;
    g.lineStyle(1, light, 1 - r * 0.85).strokeEllipse(x, y, 10 + 25 * r, 4 + 9 * r);
  }
  if (legend) {
    const dx = x + 5 * Math.sin(t * Math.PI * 2);
    g.fillStyle(0x193844, .86).fillEllipse(dx, y, 23, 5);
    g.fillTriangle(dx - 4, y, dx + 4, y, dx + 5, y - 10);
    g.lineStyle(1, light).lineBetween(dx - 4, y, dx + 5, y - 10);
  } else if (depth === "surface") {
    const arc = Math.sin(t * Math.PI);
    const dx = x + 16 * t - 8;
    g.fillStyle(0x204451, .6).fillEllipse(dx, y, 9, 3);
    g.fillStyle(0xeafaff, arc).fillEllipse(dx, y - 10 * arc, 7, 3);
    g.fillTriangle(dx - 2, y - 10 * arc, dx - 6, y - 10 * arc - 2, dx - 6, y - 10 * arc + 2);
  } else if (depth === "midwater") {
    for (const side of [-1, 1]) {
      const dx = x + side * 7;
      const dy = y - 14 + side * 6 * Math.cos(t * Math.PI * 2);
      const wing = 2 + Math.sin(t * Math.PI * 6) * 2;
      g.lineStyle(1.5, 0xfff8d6).lineBetween(dx - 5, dy - wing, dx, dy).lineBetween(dx, dy, dx + 5, dy - wing);
    }
  } else {
    g.fillStyle(0xc69e60, .55).fillEllipse(x, y, 21, 7);
    for (let i = 0; i < 4; i++) {
      const r = (t + i / 4) % 1;
      g.lineStyle(1, 0xffefc3, 1 - r * .6).strokeCircle(x + i * 4 - 6, y - r * 10, 1 + r);
    }
  }
}
