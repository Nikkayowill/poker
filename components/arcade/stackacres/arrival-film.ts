import { ARRIVAL_FPS, ARRIVAL_SECONDS, LANDINGS, walkCell } from "@/lib/stackacres/arrival-timing";

type Context = CanvasRenderingContext2D;
export interface ArrivalCast {
  valley: HTMLImageElement;
  coach: HTMLImageElement;
  farmer: HTMLImageElement;
  ray: HTMLImageElement;
  key: HTMLImageElement;
  porch: HTMLImageElement;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
function smooth(u: number) {
  const p = clamp(u);
  return p * p * (3 - 2 * p);
}

/** Seen through the window. Nearby posts move much faster than the ridgeline. */
function ride(c: Context, cast: ArrivalCast, t: number) {
  c.drawImage(cast.valley, 24 + 58 * t, 69, 845, 363, 0, 20, 640, 310);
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
  c.translate(0, bump);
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

/** Render one independent frame. Seeking and replay never accumulate simulation time. */
export function drawArrival(c: Context, cast: ArrivalCast, frame: number) {
  const t = frame / ARRIVAL_FPS;
  const beat = (from: number, to: number) => clamp((t - from) / (to - from));
  const ease = (from: number, to: number) => smooth(beat(from, to));
  c.save();
  c.scale(c.canvas.width / 640, c.canvas.height / 360);
  c.save();
  if (t < 6) {
    ride(c, cast, t);
  } else if (t >= 26 && t < 29.75) {
    const push = ease(26, 30);
    c.drawImage(cast.key, -28 * push, -14 * push, 640 + 56 * push, 360 + 31.5 * push);
    const flare = 13 * Math.exp(-(((t - 27.4) * 5) ** 2));
    c.fillStyle = "#fffbd0";
    c.fillRect(334 - flare, 137, 2 * flare, 1);
    c.fillRect(334, 137 - flare, 1, 2 * flare);
  } else if (t >= 38) {
    porch(c, cast, t);
  } else {
    roadside(c, cast, frame);
  }
  c.restore();
  const shade = c.createRadialGradient(320, 175, 140, 320, 175, 380);
  shade.addColorStop(0, "#35132b00");
  shade.addColorStop(1, "#1b102a73");
  c.fillStyle = shade;
  c.fillRect(0, 0, 640, 360);
  c.fillStyle = "#100e17";
  c.fillRect(0, 0, 640, 21);
  c.fillRect(0, 339, 640, 21);
  c.save();
  c.textAlign = "center";
  c.shadowColor = "#190d18";
  c.shadowBlur = 6;
  c.shadowOffsetY = 2;
  const line = (start: number, end: number, words: string) => {
    if (t < start || t >= end) return;
    c.globalAlpha = ease(start, start + 0.3) * (1 - ease(end - 0.3, end));
    c.fillStyle = "#170e20ba";
    c.beginPath();
    c.roundRect(193, 275, 254, 55, 7);
    c.fill();
    c.font = "bold 10px sans-serif";
    c.fillStyle = "#ffdb8d";
    c.fillText("G R A N D D A D D Y   R A Y", 320, 293);
    c.font = "bold 18px Georgia, serif";
    c.fillStyle = "#fff7df";
    c.fillText(words, 320, 317);
  };
  line(19.2, 21.4, "“There you are.”");
  line(26.4, 29.5, "“Kept this for you.”");
  line(30, 33, "“Welcome home, kiddo.”");
  if (t >= 38) {
    c.globalAlpha = ease(38.6, 40.2) * (1 - ease(43.2, 44.5));
    c.font = "bold 48px Georgia, serif";
    c.lineWidth = 4;
    c.strokeStyle = "#4b2530";
    c.strokeText("StackAcres", 373, 135);
    c.fillStyle = "#fff3c5";
    c.fillText("StackAcres", 373, 135);
  }
  c.restore();
  c.globalAlpha = 1 - ease(0, 1) + ease(43.4, ARRIVAL_SECONDS - 0.1);
  c.fillStyle = "#000";
  c.fillRect(0, 0, 640, 360);
  c.restore();
}

function roadside(c: Context, cast: ArrivalCast, frame: number) {
  const t = frame / ARRIVAL_FPS;
  const beat = (from: number, to: number) => clamp((t - from) / (to - from));
  const ease = (from: number, to: number) => smooth(beat(from, to));
  // Cut to the steps, hold on the new arrival, then reverse to Ray and pull wide.
  const camera = (x: number, y: number, z: number) => {
    c.translate(320, 180);
    c.scale(z, z);
    c.translate(-Math.max(320 / z, Math.min(x, 640 - 320 / z)), -Math.min(y, 360 - 180 / z));
  };
  if (t < 10.25) camera(314, 191, 1.03 + (t - 6) * 0.03);
  else if (t < 14.5) camera(233, 242 + 43 * ease(11, 13.8), 3.45 - 0.35 * beat(10.25, 14.5));
  else if (t < 19) camera(267 + 35 * ease(15, 19), 260, 2.35 - 0.6 * beat(15, 19));
  else if (t < 21.5) camera(421, 285, 3.6 + 0.45 * beat(19, 21.5));
  else if (t < 26) camera(340 + 14 * ease(21.5, 26), 267, 1.85 + 0.42 * ease(21.5, 26));
  else {
    const pull = ease(32, 37.8);
    camera(366 - 46 * pull, 276 - 96 * pull, mix(3, 1, pull));
  }
  c.imageSmoothingEnabled = true;
  c.drawImage(cast.valley, 0, 0, 640, 360);
  const shadow = (x: number, y: number, rx: number, ry: number) => {
    c.fillStyle = "#341a3380";
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fill();
  };
  const departure = beat(15, 18.75);
  const coach = -154 - 364 * (1 - beat(6, 10)) ** 2 + 850 * departure ** 2;
  const door = coach + 388;
  const axle = 296 + Math.sin(beat(9.7, 10.3) * Math.PI) * 2;
  if (coach < 640) {
    shadow(coach + 253, 295, 242, 9);
    c.drawImage(cast.coach, coach, axle - 160, 480, 160);
  }
  c.imageSmoothingEnabled = false;
  // Physical cells in the two 18-column sheets. Their tagged frame indices differ.
  const actor = (image: HTMLImageElement, cell: number, x: number, y: number, size: number) => {
    c.drawImage(image, cell % 18 * 80 + 24, Math.floor(cell / 18) * 80 + 24, 32, 32,
      x - 16 * size, y - 32 * size, size * 32, size * 32);
  };
  const idle = Math.floor(t * 3) % 4;
  const x = 234 + 106 * beat(518 / 24, 610 / 24);
  const ray = 446 - 56 * beat(536 / 24, 580 / 24);
  const y = LANDINGS.stairs.reduce((height, contact, i) =>
    height + [11, 10, 17, 15][i] * smooth((frame - contact + 7) / 7), 262);
  // Folding door leaves retract to expose the farmer on the top step.
  const closed = 1 - ease(10.3, 10.96) + ease(13.88, 14.46);
  const drawDoors = () => {
    for (const side of [-1, 1]) {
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
  };
  if (closed > 0 && t >= 12 && coach < 640) drawDoors();
  if (t >= 10.3) {
    if (frame >= LANDINGS.stairs[2]) shadow(x + 5, y, 21, 4);
    const standing = t < 17.7 ? idle : t >= 33.55 ? 4 + idle : 12 + idle;
    const pose = walkCell(frame, LANDINGS.stairs, 152) ?? walkCell(frame, LANDINGS.farmer, 170) ?? standing;
    actor(cast.farmer, pose, x, y, 2.05 + 0.42 * ease(12, 13.4));
  }
  if (closed > 0 && t < 12) drawDoors();
  shadow(ray + 6, 314, 21, 4);
  const waiting = t >= 33 ? 4 + idle : t >= 19 && t < 21.5 ? idle : 8 + idle;
  actor(cast.ray, walkCell(frame, LANDINGS.ray, 28) ?? waiting, ray, 314, 2.48);
  // Autumn leaves at different depths and sunlit road dust.
  for (let i = 0; i < 62; i++) {
    const px = (i * 117 + t * (6 + i % 14)) % 650;
    const py = (i * 53 + t * (i < 9 ? 14 : 2) + 6 * Math.sin(i + t)) % 340;
    c.fillStyle = i < 9 ? "#da681d" : "#ffed9bab";
    c.fillRect(px, py, i < 9 ? 4 : 1, i < 9 ? 1.7 + Math.sin(t * 4 + i) : 1);
  }
}
