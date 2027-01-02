import { ARRIVAL_FPS, ARRIVAL_SECONDS, LANDINGS, TALK_SECONDS, arrivalCamera, arrivalPoses } from "@/lib/stackacres/arrival-timing";

import { doorGap, drawCoach } from "./arrival-coach";
import { clamp01, smoothstep } from "@/lib/stackacres/maths";

type Context = CanvasRenderingContext2D;
interface ArrivalCast {
  farmer: HTMLImageElement;
  ray: HTMLImageElement;
  title: HTMLImageElement;
}

const smooth = (u: number) => smoothstep(clamp01(u));

/** The stop cord sways against the live view through the bus window. */
function ride(c: Context, t: number) {
  const lean = 1 + 0.65 * smooth((t - 4) / 1.6);
  c.translate(320, 165);
  c.scale(lean, lean);
  c.translate(-320, -165);
  const bump = Math.sin(5 * t) + 0.45 * Math.cos(13 * t);
  c.translate(0, Math.round(bump));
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

/** Only the foreground is drawn here. The running map supplies the scenery. */
export function drawArrival(c: Context, cast: ArrivalCast, frame: number) {
  const t = frame / ARRIVAL_FPS;
  const ease = (from: number, to: number) => smooth((t - from) / (to - from));
  c.clearRect(0, 0, 640, 360);
  c.save();
  const light = c.createRadialGradient(520, 0, 0, 420, 110, 475);
  light.addColorStop(0, "#ffe29870");
  light.addColorStop(0.55, "#ffae5310");
  light.addColorStop(1, "#23163259");
  c.fillStyle = light;
  c.fillRect(0, 0, 640, 360);
  // Soft bands of light through the canopy, drifting across the yard.
  const drift = 12 * Math.sin(t * 0.36);
  const sun = c.createLinearGradient(180 + drift, 0, 490 + drift, 200);
  for (const [position, alpha] of [[0, 0], [0.36, 0], [0.42, 0.08], [0.49, 0], [0.53, 0.12], [0.68, 0], [0.73, 0.065], [0.77, 0]]) {
    sun.addColorStop(position, `rgba(255, 231, 165, ${alpha})`);
  }
  c.fillStyle = sun;
  c.fillRect(0, 0, 640, 360);
  if (t < 5.6) {
    c.save();
    c.globalAlpha = 1 - ease(4.4, 5.6);
    ride(c, t);
    c.restore();
  }
  if (t > 4.4 && t < 39 + TALK_SECONDS) {
    c.save();
    c.globalAlpha = ease(4.4, 5.6) * (1 - ease(37 + TALK_SECONDS, 39 + TALK_SECONDS));
    roadside(c, cast, frame);
    c.restore();
  }
  c.fillStyle = "#100e17";
  c.fillRect(0, 0, 640, 20);
  c.fillRect(0, 340, 640, 20);
  // The wordmark settles over the pond.
  c.imageSmoothingEnabled = false;
  c.globalAlpha = Math.round(16 * ease(39 + TALK_SECONDS, 40 + TALK_SECONDS)) / 16;
  c.drawImage(cast.title, 134, 56, 372, 72);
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
