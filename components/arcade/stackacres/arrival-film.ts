import { ARRIVAL_FPS, ARRIVAL_SECONDS, LANDINGS, TALK_SECONDS, arrivalCamera, arrivalPoses } from "@/lib/stackacres/arrival-timing";

import { doorGap, drawCoach } from "./arrival-coach";
import { clamp01, smoothstep } from "@/lib/stackacres/maths";

type Context = CanvasRenderingContext2D;
interface ArrivalCast {
  valley: HTMLImageElement;
  farmer: HTMLImageElement;
  ray: HTMLImageElement;
  porch: HTMLImageElement;
  title: HTMLImageElement;
}

const smooth = (u: number) => smoothstep(clamp01(u));

/** Seen through the window. Nearby posts move much faster than the ridgeline. */
function ride(c: Context, cast: ArrivalCast, t: number) {
  // Lean toward the glass until the window frame slides out of view.
  const lean = 1 + 0.6 * clamp01((t - 4.4) / 1.8) ** 2;
  c.translate(320, 165);
  c.scale(lean, lean);
  c.translate(-320, -165);
  c.drawImage(cast.valley, 24 + Math.round(58 * t), 69, 845, 363, 0, 20, 640, 310);
  // A pair of swallows cross the distant fields just before the stop.
  c.strokeStyle = "#452c3b";
  c.lineWidth = 1.5;
  for (let i = 0; i < 2; i++) {
    const x = 674 - 104 * t + i * 28;
    const y = 126 - t * 9 + 16 * i + 6 * Math.sin(t * 2);
    const flap = 4 * Math.sin(17 * t + i);
    c.beginPath();
    c.moveTo(x - 6, y + flap);
    c.lineTo(x, y);
    c.lineTo(x + 6, y + flap);
    c.stroke();
  }
  c.fillStyle = "#ffc16318";
  c.fillRect(0, 0, 640, 360);
  for (let i = 0; i < 6; i++) {
    const x = 680 - (i * 155 + t * 300) % 930;
    c.fillStyle = "#37233a";
    c.fillRect(x, 223, 18, 128);
    c.fillStyle = "#aa6450";
    c.fillRect(x, 220, 18, 4);
  }
  const bump = Math.sin(5 * t) + 0.45 * Math.cos(13 * t);
  c.translate(0, Math.round(bump));
  for (const y of [245, 276]) {
    c.fillStyle = "#42263c";
    c.fillRect(0, y, 640, 19);
    c.fillStyle = "#ad674d";
    c.fillRect(0, y, 640, 3);
  }
  // Window gasket, reflected light and the stop-request cord.
  c.fillStyle = "#211b30";
  c.lineWidth = 18;
  c.strokeStyle = "#211b30";
  c.beginPath();
  c.roundRect(40, 38, 560, 255, 36);
  c.rect(660, -20, -680, 400);
  c.fill("evenodd");
  c.stroke();
  c.strokeStyle = "#e3a96c";
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = "#ffebbe21";
  c.beginPath();
  c.moveTo(105, 49); c.lineTo(190, 49); c.lineTo(315, 282); c.lineTo(230, 282);
  c.fill();
  c.fillStyle = "#945449";
  c.fillRect(0, 307, 640, 4);
  c.fillStyle = "#86402c";
  c.fillRect(12, 73, 616, 5);
  c.fillStyle = "#ffcc72";
  c.fillRect(12, 73, 616, 2);
  c.translate(490, 74);
  c.rotate(0.07 * Math.sin(4 * t) + 0.2 * Math.sin(8 * t) * Math.exp(-Math.abs(t - 4) * 3));
  c.fillStyle = "#45253a";
  c.fillRect(-2, 0, 4, 31);
  c.lineWidth = 5;
  c.strokeStyle = "#773b31";
  c.strokeRect(-11, 28, 22, 25);
  c.lineWidth = 2;
  c.strokeStyle = "#ffc366";
  c.strokeRect(-11, 28, 22, 25);
}

function porch(c: Context, cast: ArrivalCast, t: number) {
  c.drawImage(cast.porch, 0, 0, 640, 360);
  // Brass tubes and a wooden wind sail on separate pendulums.
  c.translate(165, 20);
  c.rotate(0.035 * Math.sin(2.5 * t));
  c.fillStyle = "#422130";
  c.fillRect(-1, 0, 2, 37);
  c.fillRect(-32, 34, 65, 8);
  c.fillStyle = "#dd8c47";
  c.fillRect(-31, 34, 62, 3);
  for (let i = -2; i <= 2; i++) {
    c.save();
    c.translate(i * 13, 42);
    c.rotate(0.055 * Math.sin(t * (3 + i / 4) + i));
    const length = 57 + (i + 3) * 11 % 37;
    c.fillStyle = "#462331";
    c.fillRect(-1, 0, 2, 17);
    c.fillRect(-4, 16, 9, length);
    c.fillStyle = "#c67d40";
    c.fillRect(-3, 17, 5, length - 2);
    c.fillStyle = "#ffe69b";
    c.fillRect(-3, 18, 2, length - 4);
    c.restore();
  }
  c.rotate(0.09 * Math.sin(3 * t));
  c.fillStyle = "#422130";
  c.fillRect(-1, 128, 2, 39);
  c.translate(0, 170);
  c.rotate(Math.PI / 4);
  c.fillRect(-9, -9, 18, 18);
  c.fillStyle = "#df6d35";
  c.fillRect(-7, -7, 14, 14);
}

/** The three places. Each one melts into the next, and the camera never cuts while it is on the road. */
const ROAD = { from: 5, to: 6.2 };
const PORCH = { from: 36.9 + TALK_SECONDS, to: 38.6 + TALK_SECONDS };

// Only the two dissolves need a second canvas.
let incoming: HTMLCanvasElement | undefined;

function place(c: Context, draw: () => void) {
  c.save();
  c.imageSmoothingEnabled = true;
  draw();
  c.restore();
}

/** Render one independent frame. Seeking and replay never accumulate simulation time. */
function drawArrivalPlate(c: Context, cast: ArrivalCast, frame: number) {
  const t = frame / ARRIVAL_FPS;
  const window = (on: Context) => place(on, () => ride(on, cast, t));
  const road = (on: Context) => place(on, () => roadside(on, cast, frame));
  const home = (on: Context) => place(on, () => porch(on, cast, t));
  const arriving = t < ROAD.to;
  const [now, next, melt] = arriving ? [window, road, ROAD] : [t < PORCH.to ? road : home, home, PORCH];
  now(c);
  const mixed = smooth((t - melt.from) / (melt.to - melt.from));
  if (mixed > 0 && mixed < 1) {
    if (!incoming) {
      incoming = document.createElement("canvas");
      incoming.width = c.canvas.width;
      incoming.height = c.canvas.height;
    }
    next(incoming.getContext("2d")!);
    c.save();
    c.globalAlpha = mixed;
    c.drawImage(incoming, 0, 0);
    c.restore();
  }
}

export function drawArrival(c: Context, cast: ArrivalCast, frame: number) {
  drawArrivalPlate(c, cast, frame);
  const t = frame / ARRIVAL_FPS;
  const ease = (from: number, to: number) => smooth((t - from) / (to - from));

  c.save();
  c.fillStyle = "#100e17";
  c.fillRect(0, 0, 640, 20);
  c.fillRect(0, 340, 640, 20);
  // The game's own wordmark at twice its size, clear of the chimes.
  c.imageSmoothingEnabled = false;
  c.globalAlpha = Math.round(16 * ease(39 + TALK_SECONDS, 40 + TALK_SECONDS)) / 16;
  c.drawImage(cast.title, 228, 56, 372, 72);
  c.globalAlpha = Math.round(16 * (1 - ease(0, 1) + ease(43.4 + TALK_SECONDS, ARRIVAL_SECONDS - 0.1))) / 16;
  c.fillStyle = "#000";
  c.fillRect(0, 0, 640, 360);
  c.restore();
}

const ROAD_Y = 294;
const TYRES = 278;
const STOP = 208;

function roadside(c: Context, cast: ArrivalCast, frame: number) {
  const t = frame / ARRIVAL_FPS;
  const { x, y, zoom } = arrivalCamera(t);
  const dx = 320 - x * zoom;
  const dy = 180 - y * zoom;
  c.setTransform(zoom, 0, 0, zoom, dx, dy);
  c.drawImage(cast.valley, 0, 0, 640, 360);

  const shadow = (x: number, y: number, rx: number, ry: number) => {
    c.fillStyle = "#341a3366";
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fill();
  };

  const beat = (from: number, to: number) => clamp01((t - from) / (to - from));
  const door = Math.round(STOP - 350 * (1 - beat(5.5, 10)) ** 2 + 640 * beat(15, 18.75) ** 2);
  const closed = 1 - smoothstep(beat(10.3, 10.96)) + smoothstep(beat(13.88, 14.46));
  if (door < 840) {
    shadow(door - 40, TYRES, 152, 7);
    drawCoach(c, door, TYRES, closed);
  }

  const { farmer, ray } = arrivalPoses(frame);
  // Keep both sprites on a fixed 2x pixel grid throughout the camera move.
  const actor = (image: HTMLImageElement, pose: typeof farmer, x: number, y: number) => {
    const { frame: src, spriteSourceSize: offset } = pose;
    c.save();
    c.resetTransform();
    c.imageSmoothingEnabled = false;
    c.drawImage(image, src.x, src.y, src.w, src.h,
      Math.round(x * zoom + dx) + (offset.x - 40) * 2,
      Math.round(y * zoom + dy) + (offset.y - 56) * 2, src.w * 2, src.h * 2);
    c.restore();
  };
  const walk = (contacts: readonly number[]) =>
    clamp01((frame - contacts[0] + 4) / (contacts[contacts.length - 1] - contacts[0] + 8));
  if (t >= 10.3) {
    const x = STOP + 20 * clamp01((frame - 298) / 26) + 80 * walk(LANDINGS.farmer);
    const y = LANDINGS.stairs.reduce((height, contact, i) =>
      height + [8, 8, 14, 8][i] * smoothstep(clamp01((frame - contact + 7) / 7)), TYRES - 22);
    if (frame >= LANDINGS.stairs[2]) shadow(x + 3, y + 2, 17, 4);
    c.save();
    if (t < 11) {
      const gap = doorGap(closed);
      c.beginPath();
      c.rect(door - gap, TYRES - 102, gap * 2, 102);
      c.clip();
    }
    actor(cast.farmer, farmer, x, y);
    c.restore();
  }
  const rayX = 408 - 44 * walk(LANDINGS.ray);
  shadow(rayX + 3, ROAD_Y + 2, 17, 4);
  actor(cast.ray, ray, rayX, ROAD_Y);

  // Autumn leaves at different depths and sunlit road dust.
  for (let i = 0; i < 62; i++) {
    const px = (i * 117 + t * (6 + i % 14)) % 650;
    const py = (i * 53 + t * (i < 9 ? 14 : 2) + 6 * Math.sin(i + t)) % 340;
    c.fillStyle = i < 9 ? "#da681d" : "#ffed9bab";
    c.fillRect(px, py, i < 9 ? 4 : 1, i < 9 ? 1.7 + Math.sin(t * 4 + i) : 1);
  }
}
