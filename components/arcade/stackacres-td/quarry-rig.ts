/**
 * The woods' animals, drawn from a skeleton instead of a sprite sheet: a few
 * tapered limbs, shaded in flat tones and outlined, at whatever size is asked for.
 *
 * One rig does two jobs. The map bakes small frames of it once, so a herd costs
 * what any sprite costs. The aim view draws it large and live, so a buck lowers
 * its head, flicks an ear and lifts it again the moment it hears something, and
 * no two breaths look the same.
 *
 * All original, drawn here. No Phaser, no DOM: it fills a plain pixel buffer,
 * and the scenes copy that into a texture.
 *
 * Bones are in rig units, x along the body facing right and y up from the
 * ground. A grown deer is about 104 long.
 */

import type { QuarrySpecies } from "@/lib/stackacres/hunting";

export interface QuarryPose {
  /** Walk cycle, 0 to 1, or null when all four feet are down. */
  readonly stride: number | null;
  /** Head: 0 down in the grass, 1 up and looking. */
  readonly head: number;
  /** Ears pricked and tail up, 0 to 1. */
  readonly alarm: number;
  /** A bounding gallop, 0 to 1 through one bound. Overrides the walk. */
  readonly bound?: number | null;
  /** Seconds, for breathing, an ear and the tail. */
  readonly t: number;
  /** A young one: smaller, rounder, no antlers or tusks. */
  readonly young?: boolean;
  /** A deer with antlers. */
  readonly antlers?: boolean;
}

/** Rig units each animal needs, with room to bound: width, height, where x=0 sits, and the middle of its body. */
export const RIG_BOX: Readonly<Record<QuarrySpecies, { w: number; h: number; left: number; middle: number }>> = {
  deer: { w: 136, h: 146, left: 14, middle: 46 },
  boar: { w: 122, h: 88, left: 12, middle: 36 },
  rabbit: { w: 70, h: 72, left: 10, middle: 22 },
};

/** Where the middle of the body falls across a frame, 0 to 1, for a sprite's origin. */
export function rigOriginX(species: QuarrySpecies): number {
  const { w, left, middle } = RIG_BOX[species];
  return (left + middle) / w;
}

type Bone = readonly [x: number, y: number, r: number];
/** Light to dark, then the pale colour its underside takes, if it has one. */
interface Coat {
  readonly tones: readonly [number, number, number, number];
  readonly under?: readonly [number, number];
}

const rgb = (hex: string): number => parseInt(hex.slice(1), 16);
const coat = (tones: [string, string, string, string], under?: [string, string]): Coat => ({
  tones: tones.map(rgb) as unknown as Coat["tones"],
  under: under ? [rgb(under[0]), rgb(under[1])] : undefined,
});

const OUTLINE = rgb("#2b1d33");
const DARK = rgb("#33233a");
const EYE_LIGHT = rgb("#f6ead2");

const COATS = {
  deer: coat(["#e0a365", "#c37f48", "#9c5d3b", "#74433a"], ["#f3dfbd", "#cfae8b"]),
  deerFar: coat(["#9c5d3b", "#86503a", "#6a3e38", "#553238"]),
  deerFace: coat(["#d4955a", "#b5733f", "#8f5438", "#6a3e38"]),
  pale: coat(["#fff6e0", "#f0dcba", "#cfae8b", "#a98672"]),
  antler: coat(["#f4e4c0", "#d9bf90", "#a98a68", "#7c6150"]),
  hoof: coat(["#5a4450", "#46323f", "#38283a", "#2b1d33"]),
  boar: coat(["#9a8478", "#776258", "#584850", "#42343f"], ["#6c5852", "#4c3d46"]),
  boarFar: coat(["#584850", "#4c3d46", "#42343f", "#382b38"]),
  boarSnout: coat(["#cf9d8d", "#ad7a72", "#865a5e", "#62424d"]),
  piglet: coat(["#d9a06a", "#b97d4e", "#935d41", "#6e4539"], ["#efd2a4", "#cba67c"]),
  pigletFar: coat(["#935d41", "#7d4f3c", "#6e4539", "#573638"]),
  rabbit: coat(["#d9bc93", "#b6966f", "#8f7259", "#6b5349"], ["#fbf0da", "#d8c4a4"]),
  rabbitFar: coat(["#8f7259", "#7d6350", "#6b5349", "#574343"]),
  ear: coat(["#eab0a0", "#cf8f86", "#a86c6b", "#80505a"]),
};

/** A pixel buffer: 0xAABBGGRR, the order canvas image data reads on every machine this runs on. */
export class RigCanvas {
  readonly data: Uint32Array;
  readonly bytes: Uint8ClampedArray<ArrayBuffer>;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    const buffer = new ArrayBuffer(w * h * 4);
    this.data = new Uint32Array(buffer);
    this.bytes = new Uint8ClampedArray(buffer);
  }

  clear(): void {
    this.data.fill(0);
  }

  set(x: number, y: number, colour: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = (0xff000000 | ((colour & 0xff) << 16) | (colour & 0xff00) | (colour >> 16)) >>> 0;
  }

  /** A dark line round everything drawn, so it stands off any ground. */
  outline(): void {
    const { data, w, h } = this;
    const line = (0xff000000 | ((OUTLINE & 0xff) << 16) | (OUTLINE & 0xff00) | (OUTLINE >> 16)) >>> 0;
    const edge: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (data[i] !== 0) continue;
        if ((x > 0 && data[i - 1] !== 0) || (x < w - 1 && data[i + 1] !== 0) || (y > 0 && data[i - w] !== 0) || (y < h - 1 && data[i + w] !== 0)) edge.push(i);
      }
    }
    for (const i of edge) data[i] = line;
  }
}

class Pen {
  constructor(
    private readonly to: RigCanvas,
    private readonly scale: number,
    private readonly left: number,
    private readonly rise: number,
    private readonly tilt: number,
  ) {}

  private place(x: number, y: number): [number, number] {
    // A bound rocks the whole body about its middle.
    const px = x - 46;
    const py = y - 40;
    const cos = Math.cos(this.tilt);
    const sin = Math.sin(this.tilt);
    return [(46 + px * cos - py * sin + this.left) * this.scale, this.to.h - 1 - (40 + px * sin + py * cos + this.rise) * this.scale];
  }

  /** A limb: a run of circles joined up, shaded as one round shape lit from the upper left. */
  limb(bones: readonly Bone[], { tones, under }: Coat, belly = 0.55): void {
    const s = this.scale;
    const at = bones.map(([x, y, r]) => [...this.place(x, y), Math.max(0.5, r * s)] as const);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y, r] of at) {
      x0 = Math.min(x0, x - r);
      y0 = Math.min(y0, y - r);
      x1 = Math.max(x1, x + r);
      y1 = Math.max(y1, y + r);
    }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.to.h - 1, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.to.w - 1, Math.ceil(x1)); x++) {
        let best = 1;
        let nx = 0;
        let ny = 0;
        for (let i = 0; i < at.length; i++) {
          const a = at[i];
          const b = at[Math.min(at.length - 1, i + 1)];
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const len = dx * dx + dy * dy;
          const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len));
          const r = a[2] + (b[2] - a[2]) * t;
          const ox = (x - a[0] - dx * t) / r;
          const oy = (y - a[1] - dy * t) / r;
          const d = Math.sqrt(ox * ox + oy * oy);
          if (d < best) {
            best = d;
            nx = ox;
            ny = oy;
          }
        }
        if (best >= 1) continue;
        if (under && ny > belly) {
          this.to.set(x, y, ny > 0.86 ? under[1] : under[0]);
          continue;
        }
        const lit = -ny * 0.82 - nx * 0.3;
        this.to.set(x, y, lit > 0.5 ? tones[0] : lit > -0.12 ? tones[1] : lit > -0.62 ? tones[2] : tones[3]);
      }
    }
  }

  dot(x: number, y: number, colour: number, size = 1): void {
    const [px, py] = this.place(x, y);
    const n = Math.max(1, Math.round(size * this.scale));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.to.set(Math.round(px) + i, Math.round(py) + j, colour);
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One leg's foot through a stride: planted and sliding back for most of it, then lifted and swung forward. */
function step(phase: number, reach: number, lift: number): [number, number] {
  const p = phase - Math.floor(phase);
  if (p < 0.6) return [mix(reach, -reach, p / 0.6), 0];
  const q = (p - 0.6) / 0.4;
  return [mix(-reach, reach, q), Math.sin(Math.PI * q) * lift];
}

/** Draws one animal, facing right, standing on the bottom edge. `scale` is pixels per rig unit. */
export function drawQuarry(to: RigCanvas, species: QuarrySpecies, pose: QuarryPose, scale: number): void {
  to.clear();
  const small = pose.young ? 0.62 : 1;
  const s = scale * small;
  const bound = pose.bound ?? null;
  const air = bound === null ? 0 : Math.sin(Math.PI * bound);
  const rise = 1.5 / s + air * (species === "rabbit" ? 12 : species === "deer" ? 16 : 6);
  const tilt = bound === null ? 0 : Math.cos(Math.PI * bound) * (species === "boar" ? 0.1 : 0.24);
  const pen = new Pen(to, s, RIG_BOX[species].left + 1 / s, rise, tilt);
  if (species === "deer") deer(pen, pose, bound);
  else if (species === "boar") boar(pen, pose, bound);
  else rabbit(pen, pose, bound);
  to.outline();
}

function feet(pose: QuarryPose, bound: number | null, reach: number, lift: number): [number, number][] {
  if (bound !== null) {
    // Gathered under it at take-off, thrown out front and back at the top.
    const out = Math.sin(Math.PI * bound);
    const fore = mix(-reach * 0.9, reach * 2.1, out);
    const hind = mix(reach * 1.1, -reach * 2.3, out);
    return [[fore, out * lift * 1.8], [fore + 5, out * lift * 1.5], [hind, out * lift * 1.6], [hind + 5, out * lift * 1.3]];
  }
  if (pose.stride === null) return [[0, 0], [0, 0], [0, 0], [0, 0]];
  const p = pose.stride;
  return [step(p, reach, lift), step(p + 0.5, reach, lift), step(p + 0.25, reach, lift), step(p + 0.75, reach, lift)];
}

function deer(pen: Pen, pose: QuarryPose, bound: number | null): void {
  const breath = Math.sin(pose.t * 2.1) * 0.5;
  const [nearFore, farFore, nearHind, farHind] = feet(pose, bound, 11, 9);
  const legs = (x: number, foot: [number, number], hind: boolean, c: Coat) => {
    if (hind) {
      pen.limb([[x + 1, 48, 9], [x + 5 + foot[0] * 0.3, 35, 5.4], [x - 5 + foot[0] * 0.7, 23 + foot[1] * 0.6, 3.1]], c);
      pen.limb([[x - 5 + foot[0] * 0.7, 23 + foot[1] * 0.6, 2.9], [x - 2 + foot[0], 5 + foot[1], 2.3]], c);
      pen.limb([[x - 2 + foot[0], 4 + foot[1], 2.6], [x + foot[0], 1.4 + foot[1], 2.5]], COATS.hoof);
    } else {
      pen.limb([[x, 46, 6.6], [x + 1 + foot[0] * 0.55 + foot[1] * 0.4, 25 + foot[1] * 0.5, 3.3]], c);
      pen.limb([[x + 1 + foot[0] * 0.55 + foot[1] * 0.4, 25 + foot[1] * 0.5, 2.9], [x + foot[0], 5 + foot[1], 2.2]], c);
      pen.limb([[x + foot[0], 4 + foot[1], 2.5], [x + 1.6 + foot[0], 1.4 + foot[1], 2.5]], COATS.hoof);
    }
  };
  legs(29, farHind, true, COATS.deerFar);
  legs(72, farFore, false, COATS.deerFar);

  // The tail goes up white when it is off.
  const flag = Math.max(pose.alarm, bound === null ? 0 : 1);
  const wag = Math.sin(pose.t * 9) * (Math.sin(pose.t * 0.9) > 0.8 ? 1.6 : 0);
  pen.limb([[13, 59, 3.6], [mix(6, 5, flag), mix(47, 72, flag), 3], [mix(6.5, 1, flag) + wag, mix(43, 77, flag), 1.8]], flag > 0.5 ? COATS.pale : COATS.deerFace);

  pen.limb([[20, 53, 11.6], [30, 52, 12.4], [47, 50 - breath, 12.2], [63, 51, 13.4 + breath * 0.4], [71, 54, 11.2]], COATS.deer);
  // The pale rump every deer shows going away.
  pen.limb([[11.4, 55, 3.6], [12.4, 48, 3.2]], COATS.pale);

  legs(23, nearHind, true, COATS.deer);
  legs(66, nearFore, false, COATS.deer);

  const up = pose.head;
  const hx = mix(101, 86, up);
  const hy = mix(17, 91, up);
  const bend = mix(33, 74, up);
  pen.limb([[71, 58, 10], [mix(86, 79, up), bend, 6.8], [hx, hy, 4.9]], COATS.deer, 0.35);
  // The pale throat.
  if (up > 0.5) pen.limb([[82, 66, 3], [88, 82, 2.4]], COATS.pale);
  const face = mix(-1.15, -0.32, up);
  const fx = Math.cos(face);
  const fy = Math.sin(face);
  const along = (d: number, off = 0): [number, number] => [hx + fx * d - fy * off, hy + fy * d + fx * off];
  const flick = Math.sin(pose.t * 1.7) > 0.94 ? 3 : 0;
  // Ears: out to the side at ease, forward and up when listening.
  const ear = (side: number, c: Coat) => {
    const [bx, by] = along(-2, 3.4);
    const a = mix(2.5, 1.75, pose.alarm) + side * 0.35 + flick * 0.12 * side;
    pen.limb([[bx, by, 1.9], [bx + Math.cos(a) * 7, by + Math.sin(a) * 7, 2.6], [bx + Math.cos(a) * 13, by + Math.sin(a) * 13, 0.7]], c);
  };
  if (pose.antlers && !pose.young) antler(pen, along(0, 4), up, 0.85, COATS.antler, -3);
  ear(1, COATS.deerFar);
  pen.limb([[...along(-1), 5.6], [...along(8, -0.4), 4], [...along(15, -1), 2.7]], COATS.deerFace);
  pen.limb([[...along(9, -2.6), 2], [...along(15, -2.4), 1.8]], COATS.pale);
  pen.dot(...along(17.4, 0.6), DARK, 2.4);
  const [ex, ey] = along(4.6, 2);
  pen.dot(ex, ey, DARK, 2.4);
  pen.dot(ex, ey, EYE_LIGHT, 0.8);
  ear(-1, COATS.deerFace);
  if (pose.antlers && !pose.young) antler(pen, along(0.5, 4.4), up, 1, COATS.antler, 0);
}

function antler(pen: Pen, [x, y]: [number, number], up: number, size: number, c: Coat, shift: number): void {
  // Turned with the head, so they lie back along the neck when it grazes.
  const turn = mix(-1.0, 0, up);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const at = (dx: number, dy: number, r: number): Bone => [x + shift + (dx * cos - dy * sin) * size, y + (dx * sin + dy * cos) * size, r];
  pen.limb([at(0, 0, 1.6), at(-6, 8, 1.6), at(-9, 18, 1.4), at(-4, 28, 0.9)], c);
  pen.limb([at(-3, 4, 1.2), at(4, 12, 0.8)], c);
  pen.limb([at(-8, 14, 1.2), at(1, 21, 0.8)], c);
  pen.limb([at(-9, 19, 1.1), at(-15, 25, 0.8)], c);
}

function boar(pen: Pen, pose: QuarryPose, bound: number | null): void {
  const body = pose.young ? COATS.piglet : COATS.boar;
  const far = pose.young ? COATS.pigletFar : COATS.boarFar;
  const [nearFore, farFore, nearHind, farHind] = feet(pose, bound, 7, 5);
  const leg = (x: number, foot: [number, number], hind: boolean, c: Coat) => {
    pen.limb([[x, 26, hind ? 8.4 : 7.6], [x + (hind ? -2 : 1) + foot[0] * 0.5, 13 + foot[1] * 0.4, 4.3], [x + foot[0], 5 + foot[1], 3.1]], c);
    pen.limb([[x + foot[0], 3.6 + foot[1], 3.1], [x + 1.4 + foot[0], 1.6 + foot[1], 2.9]], COATS.hoof);
  };
  leg(25, farHind, true, far);
  leg(60, farFore, false, far);
  const wag = Math.sin(pose.t * 6) * 2;
  pen.limb([[4, 41, 1.7], [-1, mix(34, 48, pose.alarm), 1.4], [-3 + wag, mix(28, 53, pose.alarm), 1.5]], far);
  const breath = Math.sin(pose.t * 1.9) * 0.5;
  pen.limb([[17, 36, 12.6], [34, 38 + breath, 15.4], [53, 41, 17.6 + breath * 0.3], [64, 39, 15]], body, 0.66);
  if (pose.young) {
    // Piglets are striped.
    for (const y of [44, 38]) pen.limb([[18, y, 1.3], [38, y + 2, 1.3], [56, y + 3, 1.2]], COATS.pale);
  }
  leg(18, nearHind, true, body);
  leg(54, nearFore, false, body);
  if (!pose.young) {
    // The ridge of bristles down its back, up when it is roused.
    for (let i = 0; i < 13; i++) {
      const x = 16 + i * 4.4;
      const y = 48 + Math.sin((i / 12) * Math.PI * 0.75) * 9.4;
      const tall = mix(4, 8.5, pose.alarm) * (0.6 + 0.4 * Math.sin((i / 12) * Math.PI));
      pen.limb([[x, y, 1.7], [x - 3.2, y + tall, 0.6]], COATS.boarFar);
    }
  }
  const up = pose.head;
  const hx = mix(75, 76, up);
  const hy = mix(25, 41, up);
  const a = mix(-0.95, -0.28, up);
  const along = (d: number, off = 0): [number, number] => [hx + Math.cos(a) * d - Math.sin(a) * off, hy + Math.sin(a) * d + Math.cos(a) * off];
  const ear = (shift: number, c: Coat) => pen.limb([[...along(-1 + shift, 9), 3.2], [...along(-3 + shift, mix(14, 18, pose.alarm)), 2.2], [...along(-4 + shift, mix(17, 23, pose.alarm)), 0.7]], c);
  ear(4, far);
  pen.limb([[...along(-6), 13], [...along(4, -0.5), 10.6], [...along(15, -2), 6.4], [...along(21, -2.4), 4.8]], body, 0.8);
  pen.limb([[...along(22, -2.4), 4.8], [...along(24.4, -2.4), 4.6]], COATS.boarSnout);
  pen.dot(...along(26.4, -1), DARK, 1.6);
  if (!pose.young) pen.limb([[...along(15, -6), 1.6], [...along(18, -4), 1.5], [...along(18.5, 1.6), 0.7]], COATS.pale);
  const [ex, ey] = along(7, 3.6);
  pen.dot(ex, ey, DARK, 2.2);
  pen.dot(ex, ey, EYE_LIGHT, 0.7);
  ear(0, body);
}

function rabbit(pen: Pen, pose: QuarryPose, bound: number | null): void {
  const hop = bound ?? (pose.stride === null ? 0 : pose.stride);
  const out = bound !== null || pose.stride !== null ? Math.sin(Math.PI * hop) : 0;
  const sit = bound === null && pose.stride === null ? pose.head : 0.2;
  const breath = Math.sin(pose.t * 5) * 0.35;
  pen.limb([[5, 14, 4.4]], COATS.pale);
  // Far foot, then the body, then the haunch over it.
  pen.limb([[30 + out * 7, 9, 3], [32 + out * 10, 2.4, 2.4]], COATS.rabbitFar);
  pen.limb([[14, 13, 10.6 + breath], [23, mix(15, 17, sit), 10.4], [31, mix(17, 22, sit), 8]], COATS.rabbit, 0.5);
  pen.limb([[14, 12, 8.6], [17, 9, 7]], COATS.rabbit, 0.7);
  pen.limb([[12 - out * 8, 3, 2.8], [21 - out * 12, 2.6, 2.6]], COATS.rabbit);
  pen.limb([[29 + out * 8, 10, 3.3], [30 + out * 11, 2.6, 2.5]], COATS.rabbit);
  const hx = mix(38, 35, sit);
  const hy = mix(17, 33, sit);
  const twitch = Math.sin(pose.t * 2.3) > 0.9 ? 0.22 : 0;
  const ear = (lean: number, c: Coat, inner: boolean) => {
    const a = mix(2.45, 1.72, Math.max(pose.alarm, sit * 0.8)) + lean + twitch;
    const tip = (d: number, r: number): Bone => [hx - 2 + Math.cos(a) * d, hy + 5 + Math.sin(a) * d, r];
    pen.limb([tip(0, 2.2), tip(9, 2.9), tip(18, 1.2)], c);
    if (inner) pen.limb([tip(3, 0.9), tip(9, 1.3), tip(14, 0.7)], COATS.ear);
  };
  ear(0.3, COATS.rabbitFar, false);
  pen.limb([[hx, hy, 7.2], [hx + 6, hy - 1.6, 4.8]], COATS.rabbit, 0.45);
  ear(-0.12, COATS.rabbit, true);
  pen.dot(hx + 10, hy - 0.6, COATS.ear.tones[1], 1.6);
  pen.dot(hx + 3.4, hy + 2.4, DARK, 2.4);
  pen.dot(hx + 3.4, hy + 2.4, EYE_LIGHT, 0.8);
}
