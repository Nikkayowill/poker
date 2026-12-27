// No Phaser import: the lobby paints these icons and must not download the engine.
import type { LimezuIconName } from "./stock-icon";

type Ctx = CanvasRenderingContext2D;
type Stop = readonly [number, string];
type Point = readonly [number, number];

/** An icon drawn in a `w` by `h` box, scaled to fit whatever canvas it lands in. */
interface Painter {
  w: number;
  h: number;
  paint: (ctx: Ctx) => void;
}

/** An icon that is a picture file, fitted to its box without stretching. */
interface Picture {
  w: number;
  h: number;
  src: string;
  /** Rests on the bottom edge of the box instead of its middle. */
  grounded: boolean;
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

function ell(c: Ctx, cx: number, cy: number, rx: number, ry: number, rot = 0): void {
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  c.closePath();
}

function lin(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: readonly Stop[]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, colour] of stops) g.addColorStop(offset, colour);
  return g;
}

function F(c: Ctx, colour: string | CanvasGradient): void {
  c.fillStyle = colour;
  c.fill();
}

function poly(c: Ctx, points: readonly Point[]): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

function stroke(c: Ctx, colour: string, width: number): void {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke();
}

const painter = (w: number, h: number, paint: Painter["paint"]): Painter => ({ w, h, paint });

const ITEMS = "/stackacres-td/ui/items";
const crop = (name: string): Picture => ({ w: 24, h: 24, src: `${ITEMS}/crop-${name}.png`, grounded: false });
const animal = (name: string, w: number, h: number): Picture => ({ w, h, src: `${ITEMS}/animal-${name}.png`, grounded: true });

const ICONS = {
  hen: animal("hen", 14, 14),
  sheep: animal("sheep", 20, 16),
  cow: animal("cow", 24, 18),
  ox: animal("ox", 30, 22),
  hog: animal("hog", 20, 14),
  "ico-bell_pepper": crop("bell_pepper"),
  "ico-broccoli": crop("broccoli"),
  "ico-cabbage": crop("cabbage"),
  "ico-celery": crop("celery"),
  "ico-eggplant": crop("eggplant"),
  "ico-green_bean": crop("green_bean"),
  "ico-potato": crop("potato"),
  "ico-spinach": crop("spinach"),
  "ico-watering-can": { w: 24, h: 24, src: "/stackacres-td/ui/mui/tool-can.png", grounded: false },
  toolGoldenSpade: { w: 24, h: 24, src: `${ITEMS}/tool-golden-spade.png`, grounded: true },

  flower2: painter(6, 8, (c) => {
    c.beginPath();
    c.moveTo(3, 8);
    c.lineTo(3.2, 4.4);
    stroke(c, "#429322", 0.9);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ell(c, 3 + Math.cos(a) * 2.6, 3 + Math.sin(a) * 2.6 * 0.62, 2.6 * 0.68, 2.6 * 0.5);
      F(c, "#fff5c2");
    }
    ell(c, 3, 3, 2.6 * 0.4, 2.6 * 0.3);
    F(c, "#e0ae28");
  }),
  "ico-hoe": painter(24, 24, (c) => {
    c.beginPath();
    c.moveTo(4, 4);
    c.lineTo(15, 15);
    stroke(c, "#b07a45", 2.4);
    poly(c, [
      [12, 15],
      [21, 15],
      [20, 20],
      [13, 20],
    ]);
    F(c, lin(c, 12, 15, 21, 20, [[0, "#c9d0d4"], [1, "#7d868c"]]));
    c.beginPath();
    c.moveTo(13, 20);
    c.lineTo(20, 20);
    stroke(c, "#5d666c", 1.2);
  }),
  "ico-feed": painter(24, 24, (c) => {
    poly(c, [[4, 8], [20, 8], [17, 21], [7, 21]]);
    F(c, lin(c, 0, 8, 0, 21, [[0, "#b8bfc4"], [1, "#7d868c"]]));
    c.beginPath();
    c.arc(12, 8, 8, Math.PI, 0);
    stroke(c, "#9aa3a8", 1.8);
    ell(c, 12, 8.5, 7.5, 2.4);
    F(c, "#f2c94c");
  }),
  "ico-fish-bluegill": painter(24, 24, (c) => {
    poly(c, [[8, 13], [2, 7.5], [4.4, 13], [2, 18.5]]);
    F(c, "#2a5a94");
    ell(c, 13.5, 13, 7, 4.6);
    F(c, lin(c, 13.5, 8.4, 13.5, 17.6, [[0, "#5b9bdb"], [1, "#2f6bab"]]));
    ell(c, 13.5, 15.6, 5.8, 2.2);
    F(c, "#bfe3f5");
    poly(c, [[12, 8.6], [15.5, 8.6], [13.7, 5.4]]);
    F(c, "#3f7fc4");
    ell(c, 18.3, 11.6, 1, 1);
    F(c, "#12233a");
  }),
  "ico-fish-trout": painter(24, 24, (c) => {
    poly(c, [[8, 13], [2, 7.5], [4.4, 13], [2, 18.5]]);
    F(c, "#4a6a38");
    ell(c, 13.5, 13, 7, 4.6);
    F(c, lin(c, 13.5, 8.4, 13.5, 17.6, [[0, "#7a9c5c"], [1, "#526f3a"]]));
    ell(c, 13.5, 15.6, 5.8, 2.2);
    F(c, "#e9c8c2");
    for (const [x, y] of [[11, 11], [15, 10.4], [17, 13.2], [12.5, 14.6]] as const) {
      ell(c, x, y, 0.6, 0.6);
      F(c, "#33421f");
    }
    poly(c, [[12, 8.6], [15.5, 8.6], [13.7, 5.4]]);
    F(c, "#5c7e42");
    ell(c, 18.3, 11.6, 1, 1);
    F(c, "#1c2413");
  }),
  "ico-fish-catfish": painter(24, 24, (c) => {
    poly(c, [[8, 13], [2, 8], [4.4, 13], [2, 18]]);
    F(c, "#5b544a");
    ell(c, 13, 13, 7.6, 4.2);
    F(c, lin(c, 13, 8.8, 13, 17.2, [[0, "#8b8375"], [1, "#5b544a"]]));
    ell(c, 13, 15.2, 6.2, 2);
    F(c, "#c9c2b0");
    c.beginPath();
    c.moveTo(19.5, 12.4);
    c.quadraticCurveTo(22.5, 11, 22.8, 9.4);
    c.moveTo(19.5, 13.6);
    c.quadraticCurveTo(22.5, 15, 22.8, 16.6);
    stroke(c, "#3f3a32", 0.9);
    ell(c, 19.3, 12, 0.9, 0.9);
    F(c, "#161310");
  }),
  "ico-bow": painter(24, 24, (c) => {
    c.beginPath();
    c.moveTo(16, 3);
    c.quadraticCurveTo(4, 12, 16, 21);
    stroke(c, "#7a5230", 2.4);
    c.beginPath();
    c.moveTo(16, 3);
    c.lineTo(16, 21);
    stroke(c, "#efe5cf", 0.9);
    c.beginPath();
    c.moveTo(7.5, 12);
    c.lineTo(21, 12);
    stroke(c, "#a8917c", 1.3);
    poly(c, [[21, 12], [18.4, 10.3], [18.4, 13.7]]);
    F(c, "#8d9298");
    poly(c, [[8.5, 12], [6.6, 10.4], [8.4, 10.9]]);
    F(c, "#d04648");
    poly(c, [[8.5, 12], [6.6, 13.6], [8.4, 13.1]]);
    F(c, "#d04648");
  }),
  "ico-venison": painter(24, 24, (c) => {
    ell(c, 12, 12, 8.2, 6, -0.2);
    F(c, lin(c, 4, 6, 20, 18, [[0, "#c9584a"], [1, "#7e2a2a"]]));
    stroke(c, "#4f1b1b", 1);
    for (const [x1, y1, x2, y2] of [[7, 12, 13, 8.8], [9, 15, 16, 11.4]] as const) {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      stroke(c, "#f0c6b8", 1);
    }
    ell(c, 18.6, 6, 3, 3);
    F(c, "#dd9a4a");
    stroke(c, "#79491b", 0.9);
    poly(c, [[18.6, 4.2], [19.2, 5.6], [20.6, 5.7], [19.5, 6.6], [19.9, 8], [18.6, 7.2], [17.3, 8], [17.7, 6.6], [16.6, 5.7], [18, 5.6]]);
    F(c, "#fff3c4");
  }),
  "ico-pelt": painter(24, 24, (c) => {
    poly(c, [[7, 3], [12, 5], [17, 3], [19.5, 8], [17.5, 11], [20, 15], [17, 21], [12, 19], [7, 21], [4, 15], [6.5, 11], [4.5, 8]]);
    F(c, lin(c, 4, 3, 20, 21, [[0, "#b98450"], [1, "#7a5230"]]));
    stroke(c, "#4a3018", 1);
    for (const [x, y] of [[9.5, 9], [14.5, 11], [10.5, 14.5], [14, 16.5]] as const) {
      ell(c, x, y, 1.3, 1);
      F(c, "#5c3c22");
    }
  }),
  "ico-curedpelt": painter(24, 24, (c) => {
    rr(c, 4, 6, 16, 12, 2);
    F(c, lin(c, 4, 6, 20, 18, [[0, "#c79a63"], [1, "#8a5c33"]]));
    stroke(c, "#4a3018", 1);
    c.beginPath();
    c.moveTo(4.6, 12);
    c.lineTo(19.4, 12);
    stroke(c, "#6e4a2a", 1);
    rr(c, 10.4, 4.5, 3.2, 15, 1);
    F(c, "#efe5cf");
    stroke(c, "#a8917c", 0.8);
  }),
  "ico-huntingtag": painter(24, 24, (c) => {
    poly(c, [[7, 8], [17, 8], [19.5, 11], [19.5, 20], [4.5, 20], [4.5, 11]]);
    F(c, lin(c, 4, 8, 20, 20, [[0, "#f2c777"], [1, "#d49a3d"]]));
    stroke(c, "#79491b", 1);
    ell(c, 12, 12, 1.6, 1.6);
    F(c, "#79491b");
    c.beginPath();
    c.moveTo(12, 10.5);
    c.quadraticCurveTo(12, 3.5, 17.5, 3.2);
    stroke(c, "#a8917c", 1.1);
    for (const y of [15, 17.5] as const) {
      c.beginPath();
      c.moveTo(7.5, y);
      c.lineTo(16.5, y);
      stroke(c, "#79491b", 0.9);
    }
  }),
  "ico-wood": painter(24, 24, (c) => {
    rr(c, 3, 9, 18, 6, 1.4);
    F(c, lin(c, 3, 9, 3, 15, [[0, "#b98450"], [1, "#8a5c33"]]));
    stroke(c, "#5c3c22", 1);
    ell(c, 3.9, 12, 1.4, 2.2);
    F(c, "#e8c79a");
    ell(c, 3.9, 12, 0.6, 1);
    F(c, "#8a5c33");
    ell(c, 20.1, 12, 1.4, 2.2);
    F(c, "#e8c79a");
    ell(c, 20.1, 12, 0.6, 1);
    F(c, "#8a5c33");
  }),
  "ico-stone": painter(24, 24, (c) => {
    ell(c, 10.5, 15, 6.5, 5, -0.08);
    F(c, "#8a8f97");
    ell(c, 15, 13.5, 5, 4.2, 0.1);
    F(c, "#797e87");
    ell(c, 9, 12.5, 2.6, 1.7, -0.2);
    F(c, "#a7acb3");
    ell(c, 14.5, 11, 2, 1.3, 0.15);
    F(c, "#9298a0");
    stroke(c, "#5b5f66", 1);
    ell(c, 10.5, 15, 6.5, 5, -0.08);
    stroke(c, "#5b5f66", 1);
    ell(c, 15, 13.5, 5, 4.2, 0.1);
  }),
  "ico-straw": painter(24, 24, (c) => {
    rr(c, 5, 8, 14, 11, 3);
    F(c, "#efd98a");
    for (const x of [7, 10, 13, 16]) {
      c.beginPath();
      c.moveTo(x, 7);
      c.lineTo(x + 2, 20);
      stroke(c, "#a8913f", 1.1);
    }
    rr(c, 5, 8, 14, 11, 3);
    stroke(c, "#a8913f", 1);
  }),
  "ico-cake": painter(24, 24, (c) => {
    ell(c, 12, 19.5, 9, 1.8);
    F(c, "#e9e2d6");
    stroke(c, "#b9ad99", 1);
    rr(c, 5, 11, 14, 8, 1.6);
    F(c, lin(c, 5, 11, 19, 19, [[0, "#f3d9a4"], [1, "#d9ae6a"]]));
    stroke(c, "#a9762a", 1.3);
    rr(c, 5, 14.2, 14, 1.6, 0.6);
    F(c, "#e8a0a8");
    rr(c, 4.5, 9, 15, 3.6, 1.8);
    F(c, "#fbf4ea");
    stroke(c, "#c9b899", 1.1);
    ell(c, 8, 12.6, 1, 1.4);
    F(c, "#fbf4ea");
    ell(c, 14.5, 12.9, 1, 1.7);
    F(c, "#fbf4ea");
    ell(c, 12, 7.6, 1.9, 1.9);
    F(c, "#c9364a");
    stroke(c, "#8e1f30", 0.9);
  }),
  "ico-scythe": painter(24, 24, (c) => {
    c.beginPath();
    c.moveTo(6, 21);
    c.quadraticCurveTo(11, 15, 15.5, 7.5);
    stroke(c, "#8d6738", 2.4);
    c.beginPath();
    c.moveTo(10.4, 15.2);
    c.lineTo(14.2, 16.2);
    stroke(c, "#a7784a", 1.8);
    c.beginPath();
    c.moveTo(15.5, 7.2);
    c.quadraticCurveTo(6.5, 3.4, 3.2, 8.6);
    c.quadraticCurveTo(8.4, 6.2, 15.2, 9.6);
    c.closePath();
    F(c, lin(c, 3, 4, 16, 10, [[0, "#e8edf1"], [0.55, "#aeb7bf"], [1, "#6d777f"]]));
    c.beginPath();
    c.moveTo(15.5, 7.2);
    c.quadraticCurveTo(6.5, 3.4, 3.2, 8.6);
    stroke(c, "rgba(255,255,255,.85)", 0.9);
  }),
  cutterMower: painter(24, 24, (c) => {
    c.beginPath();
    c.moveTo(4.6, 3.6);
    c.lineTo(11.6, 13.6);
    stroke(c, "#8d6738", 2.2);
    c.beginPath();
    c.moveTo(2.8, 4.8);
    c.lineTo(6.6, 2.2);
    stroke(c, "#3b3430", 2);
    c.fillStyle = "#9aa3ab";
    c.fillRect(13, 9.4, 4.6, 2.9);
    c.beginPath();
    c.moveTo(9, 18.2);
    c.quadraticCurveTo(9.4, 11.8, 15.3, 11.6);
    c.quadraticCurveTo(21.2, 11.8, 21.6, 18.2);
    c.closePath();
    F(c, lin(c, 9, 11.6, 9, 18.2, [[0, "#e45b4c"], [1, "#9c2f25"]]));
    for (const x of [11, 19.6]) {
      c.beginPath();
      c.arc(x, 19.2, 2.7, 0, Math.PI * 2);
      c.fillStyle = "#2f2a26";
      c.fill();
      c.beginPath();
      c.arc(x, 19.2, 1, 0, Math.PI * 2);
      c.fillStyle = "#b9b1a6";
      c.fill();
    }
  }),
} satisfies Record<string, Painter | Picture>;

/** Every icon `StackAcresIcon` can show: drawn here, or a LimeZu asset file. */
export type PainterName = keyof typeof ICONS | LimezuIconName;

const pictures = new Map<string, HTMLImageElement>();

function picture(src: string): HTMLImageElement {
  let img = pictures.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = src;
    pictures.set(src, img);
  }
  return img;
}

/** Draws an icon, centred and fitted, into a canvas `size` CSS pixels square, at up to 3x density.
 *  Returns the picture still being fetched, if any, so the caller can paint again when it loads. */
export function paintIcon(canvas: HTMLCanvasElement, name: PainterName, size: number): HTMLImageElement | null {
  if (!(name in ICONS)) return null;
  const icon: Painter | Picture = ICONS[name as keyof typeof ICONS];
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(size * dpr));
  canvas.height = Math.max(1, Math.round(size * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const k = Math.min(size / icon.w, size / icon.h) * dpr;
  ctx.translate((size * dpr - icon.w * k) / 2, (size * dpr - icon.h * k) / 2);
  ctx.scale(k, k);
  if ("paint" in icon) {
    icon.paint(ctx);
    return null;
  }
  const img = picture(icon.src);
  if (!img.complete || img.naturalWidth === 0) return img;
  const fit = Math.min(icon.w / img.naturalWidth, icon.h / img.naturalHeight);
  const w = img.naturalWidth * fit;
  const h = img.naturalHeight * fit;
  ctx.drawImage(img, (icon.w - w) / 2, icon.grounded ? icon.h - h : (icon.h - h) / 2, w, h);
  return null;
}
