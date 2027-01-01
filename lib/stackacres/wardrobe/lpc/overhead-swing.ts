import type { SwingTool } from "@/lib/stackacres-td/swing";
import { blankImage, compositeOver, type RgbaImage } from "./bake-pixels";
import type { Rgb } from "./tint";

type Point = readonly [x: number, y: number];
type Pose = {
  grip: Point;
  head: Point;
  elbows: readonly [Point, Point];
};

// Coordinates in the 48px LPC cell, relative to planted feet. The hands
// travel together on the shaft. The second hand slides in on the downswing.
const PROFILE: Pose[] = [
  { grip: [5, -12], head: [12, -28], elbows: [[-2, -10], [8, -13]] },
  { grip: [6, -19], head: [3, -36], elbows: [[-1, -15], [9, -19]] },
  { grip: [4, -28], head: [-11, -37], elbows: [[-4, -24], [8, -23]] },
  { grip: [7, -21], head: [14, -37], elbows: [[1, -20], [10, -20]] },
  { grip: [7, -9], head: [19, -4], elbows: [[1, -9], [10, -13]] },
  { grip: [7, -10], head: [20, -7], elbows: [[1, -9], [10, -14]] },
  { grip: [6, -10], head: [20, -9], elbows: [[0, -9], [9, -14]] },
  { grip: [5, -12], head: [17, -21], elbows: [[-1, -9], [9, -13]] },
];
const FRONT: Pose[] = [
  { grip: [0, -11], head: [13, -22], elbows: [[-7, -10], [8, -11]] },
  { grip: [-2, -20], head: [12, -31], elbows: [[-9, -17], [9, -19]] },
  { grip: [-3, -30], head: [14, -36], elbows: [[-10, -23], [10, -23]] },
  { grip: [-2, -23], head: [9, -37], elbows: [[-9, -18], [10, -20]] },
  { grip: [-2, -10], head: [5, -2], elbows: [[-7, -9], [7, -8]] },
  { grip: [-2, -11], head: [6, -3], elbows: [[-7, -10], [7, -9]] },
  { grip: [-2, -11], head: [9, -5], elbows: [[-8, -10], [7, -10]] },
  { grip: [-2, -11], head: [13, -13], elbows: [[-7, -10], [8, -11]] },
];
const BACK: Pose[] = [
  { grip: [3, -13], head: [12, -26], elbows: [[-7, -11], [9, -12]] },
  FRONT[1], FRONT[2], FRONT[3],
  { grip: [2, -15], head: [10, -24], elbows: [[-7, -11], [9, -13]] },
  { grip: [2, -16], head: [11, -27], elbows: [[-7, -14], [9, -16]] },
  { grip: [2, -15], head: [11, -26], elbows: [[-7, -13], [9, -15]] },
  { grip: [3, -13], head: [13, -25], elbows: [[-7, -11], [9, -12]] },
];

// Drawn with the haft pointing right and the blade down. Sample backwards
// around the socket to keep a solid pixel outline even in the diagonal poses.
const HEADS: Record<SwingTool, string[]> = {
  axe: [
    "..####..", "..#ss#..", ".##hl##.", "..#ml#..", "..#ml#..",
    ".#smlh#.", "#smmlhh#", "#hlhhh##", ".#####..",
  ],
  hoe: [
    "..####..", "..#lm#..", "..#sm#..", "..#sm#..", ".#smlh#.", ".#lhhh#.", "..####..",
  ],
  pick: [
    ".....##.", "....#h#.", "...#hl#.", "..#lm#..", "..#lm#..", ".##hl##.",
    "..#sm#..", "..#ml#..", "...#ml#.", "....#h#.", ".....##.",
  ],
};
const IRON: Record<string, Rgb> = {
  "#": [42, 30, 35], s: [73, 68, 81], m: [111, 109, 126], l: [165, 166, 174], h: [239, 228, 194],
};
const WOOD: Rgb[] = [[50, 31, 28], [122, 72, 42], [211, 149, 80]];

export function overheadSwing(
  tool: SwingTool, side: string, body: RgbaImage, stance: RgbaImage,
  skin: readonly Rgb[], cloth: readonly Rgb[], shirt: string,
): RgbaImage[] {
  const profile = side === "left" || side === "right";
  const north = side === "up";
  const sign = side === "left" ? -1 : 1;
  const poses = profile ? PROFILE : north ? BACK : FRONT;
  const upper = shirt.includes("sleeveless") ? skin : cloth;
  const lower = shirt.includes("longsleeve") ? cloth : skin;
  return poses.map(({ grip, head, elbows }, i) => {
    const cell = blankImage(48, 48);
    const drop = [0, 0, -1, 0, 3, 2, 1, 0][i];
    const lean = profile ? [0, -1, -2, 0, 3, 2, 1, 0][i] : 0;
    const [gx, gy] = grip;
    const hx = head[0];
    // The axe bites into a trunk higher than the ground-working tools.
    const hy = head[1] - (tool === "axe" && i >= 4 && i <= 6 && !north ? (profile ? 6 : 3) : 0);
    const length = Math.hypot(hx - gx, hy - gy);
    const ux = (hx - gx) / length, uy = (hy - gy) / length;
    const along = (n: number): Point => [Math.round(gx + n * ux), Math.round(gy + n * uy)];
    const hands = [grip, along(i === 2 ? 6 : 5)];

    function pixel(x: number, y: number, rgb: Rgb) {
      if (Math.abs(x) > 23 || y < -44 || y > 3) return;
      const at = ((44 + y) * cell.width + 24 + sign * x) * 4;
      cell.data[at] = rgb[0];
      cell.data[at + 1] = rgb[1];
      cell.data[at + 2] = rgb[2];
      cell.data[at + 3] = 255;
    }

    function stroke(a: Point, b: Point, radius: number, rgb: Rgb) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
      for (let n = 0; n <= steps; n++) {
        const x = a[0] + Math.round(dx * n / steps), y = a[1] + Math.round(dy * n / steps);
        for (let v = -radius; v <= radius; v++) {
          for (let u = -radius; u <= radius; u++) {
            if (u * u + v * v <= radius * radius + 1) pixel(x + u, y + v, rgb);
          }
        }
      }
    }

    function arm(which: number) {
      const shoulder: Point = [lean + (which ? 1 : -1) * (profile ? 3 : 5), -15 + drop];
      const elbow = elbows[which], hand = hands[which];
      const shade = profile && which === 1 ? 2 : 3;
      stroke(shoulder, elbow, 2, upper[0]);
      stroke(elbow, hand, 2, lower[0]);
      stroke(shoulder, elbow, 1, upper[shade]);
      stroke(elbow, hand, 1, lower[shade]);
      stroke(shoulder, elbow, 0, upper[shade + 1]);
      stroke(elbow, hand, 0, lower[shade + 1]);
    }

    function figure() {
      // The outstretched spellcast separates the sleeves from the torso.
      // Keep the head, waist and planted legs and pose the arms independently.
      const band = (source: RgbaImage, y: number, bottom: number, half: number, dx: number, dy: number) =>
        compositeOver(cell, source, 24 - half, 44 + y, half * 2, bottom - y, 24 - half + sign * dx, 44 + y + dy);
      band(stance, -6, 4, 10, 0, 0);
      band(body, -10, -6, profile ? 4 : 7, 0, 0);
      band(body, -44, -20, 20, lean, drop);
      band(body, -20, -17, 8, lean, drop);
      band(body, -17, -9, profile ? 5 : 6, lean, drop);
    }

    function drawTool() {
      const butt = along(-4);
      stroke(butt, [hx, hy], 1, WOOD[0]);
      stroke([butt[0], butt[1] + 1], [hx, hy + 1], 0, WOOD[1]);
      stroke(butt, [hx, hy], 0, WOOD[2]);
      const art = HEADS[tool];
      for (let y = -7; y <= 7; y++) {
        for (let x = -7; x <= 7; x++) {
          const row = Math.round(y * ux - x * uy) + (tool === "axe" ? 2 : tool === "hoe" ? 1 : 5);
          const col = Math.round(x * ux + y * uy) + 4;
          const colour = IRON[art[row]?.[col]];
          if (colour) pixel(hx + x, hy + y, colour);
        }
      }
      for (const [x, y] of hands) {
        stroke([x, y], [x, y], 2, skin[0]);
        stroke([x, y], [x, y], 1, skin[3]);
        stroke([x - 1, y - 1], [x, y], 0, skin[5]);
        pixel(x + 1, y, skin[2]);
      }
    }

    // A short arc follows the head during the fast descent.
    if (i === 3 || i === 4) {
      const trail: Point[] = i === 3
        ? [[-9, -39], [-3, -41], [4, -41], [hx, hy]]
        : profile ? [[18, -34], [21, -28], [22, -20], [hx, hy]]
        : north ? [[13, -37], [15, -33], [14, -29], [hx, hy]]
        : [[14, -32], [17, -21], [14, -10], [hx, hy]];
      for (let k = 1; k < trail.length; k++) stroke(trail[k - 1], trail[k], 0, k === 1 ? IRON.l : IRON.h);
    }
    if (profile || north) arm(1);
    if (north) {
      arm(0);
      if (i !== 2) drawTool();
    }
    figure();
    if (!north) {
      if (!profile) arm(1);
      arm(0);
    }
    if (!north || i === 2) drawTool();
    return cell;
  });
}
