import { ARRIVAL_FPS, ARRIVAL_SECONDS, GROUND, LANDINGS, TALK_SECONDS, arrivalCamera, walkCell } from "@/lib/stackacres/arrival-timing";

import { gradePlate } from "./arrival-pixels";

type Context = CanvasRenderingContext2D;
export interface ArrivalCast {
  valley: HTMLImageElement;
  coach: HTMLImageElement;
  farmer: HTMLImageElement;
  ray: HTMLImageElement;
  porch: HTMLImageElement;
  title: HTMLImageElement;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
function smooth(u: number) {
  const p = clamp(u);
  return p * p * (3 - 2 * p);
}

/** Seen through the window. Nearby posts move much faster than the ridgeline. */
function ride(c: Context, cast: ArrivalCast, t: number) {
  // Lean toward the glass until the window frame slides out of view.
  const lean = 1 + 0.6 * clamp((t - 4.4) / 1.8) ** 2;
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

/** Two spare layers the size of the film: the place melting in, and the people. */
const layers: HTMLCanvasElement[] = [];
function layer(c: Context, i: number): Context {
  const canvas = (layers[i] ??= document.createElement("canvas"));
  // Setting the size also wipes it.
  canvas.width = c.canvas.width;
  canvas.height = c.canvas.height;
  return canvas.getContext("2d")!;
}

/** One world unit per output pixel. The paintings are twice that size, so they are averaged down, not skipped. */
function place(c: Context, draw: () => void) {
  c.save();
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  draw();
  c.restore();
}

/** Render one independent frame. Seeking and replay never accumulate simulation time. */
export function drawArrivalPlate(c: Context, cast: ArrivalCast, frame: number) {
  const t = frame / ARRIVAL_FPS;
  const window = (on: Context) => place(on, () => ride(on, cast, t));
  const road = (on: Context) => place(on, () => roadside(on, cast, frame));
  const home = (on: Context) => place(on, () => porch(on, cast, t));
  const arriving = t < ROAD.to;
  const [now, next, melt] = arriving ? [window, road, ROAD] : [t < PORCH.to ? road : home, home, PORCH];
  now(c);
  const mixed = smooth((t - melt.from) / (melt.to - melt.from));
  if (mixed > 0 && mixed < 1) {
    const incoming = layer(c, 0);
    next(incoming);
    c.save();
    c.globalAlpha = mixed;
    c.drawImage(incoming.canvas, 0, 0);
    c.restore();
  }
  // Grading after the mix keeps a melt inside the one palette.
  gradePlate(c);
  // The people go on after the grade, in the flat colours they wear on the farm.
  const present = arriving ? mixed : 1 - mixed;
  if (present > 0) {
    const cut = layer(c, 1);
    people(cut, cast, frame);
    c.save();
    c.globalAlpha = present;
    c.drawImage(cut.canvas, 0, 0);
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

/** Where everything on the road is at one frame, shared by the painted plate and the people on top of it. */
function staging(frame: number) {
  const t = frame / ARRIVAL_FPS;
  const beat = (from: number, to: number) => clamp((t - from) / (to - from));
  const ease = (from: number, to: number) => smooth(beat(from, to));
  const coach = -154 - 364 * (1 - beat(6, 10)) ** 2 + 850 * beat(15, 18.75) ** 2;
  return {
    t,
    coach,
    door: coach + 388,
    axle: 296 + Math.sin(beat(9.7, 10.3) * Math.PI) * 2,
    // Folding door leaves retract to expose the farmer on the top step.
    closed: 1 - ease(10.3, 10.96) + ease(13.88, 14.46),
    farmer: {
      // Off the last step they are already walking along the road, toward Ray.
      x: 234 + 14 * beat(LANDINGS.stairs[1] / 24, LANDINGS.stairs[3] / 24) + 97 * beat(518 / 24, 610 / 24),
      y: LANDINGS.stairs.reduce((height, contact, i) =>
        height + [11, 10, 10, 8][i] * smooth((frame - contact + 7) / 7), GROUND - 39),
    },
    ray: { x: 446 - 54 * beat(536 / 24, 580 / 24), y: GROUND },
  };
}

function look(c: Context, t: number) {
  const { x, y, zoom } = arrivalCamera(t);
  // Whole-pixel pans, so the road never crawls under the boots.
  c.setTransform(zoom, 0, 0, zoom, Math.round(320 - x * zoom), Math.round(180 - y * zoom));
  return zoom;
}

const LEAVES = [-1, 1] as const;

function roadside(c: Context, cast: ArrivalCast, frame: number) {
  const { t, coach, door, axle, closed, farmer, ray } = staging(frame);
  look(c, t);
  c.drawImage(cast.valley, 0, 0, 640, 360);
  const shadow = (x: number, y: number, rx: number, ry: number) => {
    c.fillStyle = "#341a3380";
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fill();
  };
  if (coach < 640) {
    shadow(coach + 253, 295, 242, 9);
    c.drawImage(cast.coach, coach, axle - 160, 480, 160);
    for (const side of closed > 0 ? LEAVES : []) {
      c.save();
      c.translate(door + side * 21, axle - 109);
      c.scale(-side * closed, 1);
      c.fillStyle = "#241e30";
      c.fillRect(0, 0, 21, 96);
      c.fillStyle = "#e9bb82";
      c.fillRect(1, 1, 19, 52);
      c.fillStyle = "#074755";
      c.fillRect(1, 53, 19, 42);
      c.fillStyle = "#193451";
      c.fillRect(3, 4, 15, 37);
      c.fillRect(3, 57, 15, 34);
      c.fillStyle = "#e36b23";
      c.fillRect(1, 45, 19, 4);
      c.restore();
    }
  }
  if (frame >= LANDINGS.stairs[2]) shadow(farmer.x + 3, farmer.y, 19, 4);
  shadow(ray.x + 3, ray.y, 19, 4);
  // Autumn leaves at different depths and sunlit road dust.
  for (let i = 0; i < 62; i++) {
    const px = (i * 117 + t * (6 + i % 14)) % 650;
    const py = (i * 53 + t * (i < 9 ? 14 : 2) + 6 * Math.sin(i + t)) % 340;
    c.fillStyle = i < 9 ? "#da681d" : "#ffed9bab";
    c.fillRect(px, py, i < 9 ? 4 : 1, i < 9 ? 1.7 + Math.sin(t * 4 + i) : 1);
  }
}

/** First cell of each pose in the two 18-column sheets. Their tagged frame indices differ. */
const FARMER = { walkDown: 152, walkRight: 170 };
const RAY = { walkLeft: 28 };
/** When Ray turns to look at the farm. The farmer follows a beat later. */
const UP_THE_HILL = 34 + TALK_SECONDS;
/** The farm's six standing cells per facing, at the 160 ms each the game holds them. */
const idle = (first: number, last: number) => (t: number) =>
  [first, first + 1, first + 2, first + 3, last, last + 1][Math.floor(t / 0.16) % 6];

function people(c: Context, cast: ArrivalCast, frame: number) {
  const { t, door, axle, closed, farmer, ray } = staging(frame);
  const zoom = look(c, t);
  const view = c.getTransform();
  c.imageSmoothingEnabled = false;
  // One art pixel is 3 film pixels in the wide shots and 5 up close. It is only ever uneven mid-zoom.
  const side = Math.round(32 * (1 + 2 * zoom));
  const actor = (image: HTMLImageElement, cell: number, at: { x: number; y: number }) => {
    const left = Math.round(at.x * view.a + view.e - side / 2);
    const top = Math.round(at.y * view.d + view.f) - side;
    c.save();
    c.resetTransform();
    c.drawImage(image, cell % 18 * 80 + 24, Math.floor(cell / 18) * 80 + 24, 32, 32, left, top, side, side);
    c.restore();
  };
  if (t >= 10.3) {
    // Down the steps facing out of the door, then side-on from the first boot on the gravel.
    const onSteps = frame < (LANDINGS.stairs[1] + LANDINGS.stairs[2]) / 2;
    const standing = onSteps ? idle(0, 144) : t >= UP_THE_HILL + 0.55 ? idle(4, 146) : idle(12, 150);
    actor(cast.farmer, walkCell(frame, LANDINGS.stairs, onSteps ? FARMER.walkDown : FARMER.walkRight)
      ?? walkCell(frame, LANDINGS.farmer, FARMER.walkRight) ?? standing(t), farmer);
  }
  if (closed > 0 && t < 12) {
    // Still behind the door leaves while they fold back.
    c.globalCompositeOperation = "destination-out";
    for (const leaf of LEAVES) c.fillRect(leaf < 0 ? door - 21 : door + 21 - 21 * closed, axle - 109, 21 * closed, 96);
    c.globalCompositeOperation = "source-over";
  }
  actor(cast.ray, walkCell(frame, LANDINGS.ray, RAY.walkLeft) ?? (t >= UP_THE_HILL ? idle(4, 170) : idle(8, 172))(t), ray);
}
