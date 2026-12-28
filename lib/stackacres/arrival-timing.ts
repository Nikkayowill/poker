/** Zero-based contact frames in the 24 fps cut. Each frame is 2,000 samples at 48 kHz.
 * Recut the matching impacts in arrival.mp3 whenever these cues change. */
import { smoothstep } from "./maths";

export const ARRIVAL_FPS = 24;
/** The theme's 169-frame phrase plays twice more under Ray's talk. Everything after it is timed from here. */
export const TALK_SECONDS = (2 * 169) / ARRIVAL_FPS;
export const ARRIVAL_SECONDS = 45 + TALK_SECONDS;
export const LANDINGS = {
  stairs: [276, 291, 306, 321], // two metal treads, then two gravel contacts
  farmer: [522, 534, 546, 558, 570, 582, 594, 606],
  ray: [540, 552, 564, 576],
} as const;

/** In the six-cell walk cycles, poses 1 and 4 put the leading foot down.
 * Begin one pose before the first landing and settle after the last. */
export function walkCell(frame: number, contacts: readonly number[], firstCell: number) {
  const poseLength = (contacts[1] - contacts[0]) / 3;
  const relative = frame - contacts[0];
  if (relative < -poseLength || frame >= contacts[contacts.length - 1] + 2 * poseLength) return null;
  return firstCell + (1 + Math.floor(relative / poseLength)) % 6;
}

/** Ray's lines, shown in the same speech box he talks in on the farm. Seconds into the cut. */
const LINES = [
  { from: 19.2, to: 22.2, text: "There you are. Glad to see you!" },
  { from: 22.6, to: 26.5, text: "Made me happy to hear you volunteered." },
  { from: 26.9, to: 33.3, text: "Folks in town count on this farm. There's a lot of opportunity in helping them out." },
  { from: 33.7, to: 39.2, text: "I think you'll be a great fit. I can see you moving up the ranks." },
  { from: 39.6, to: 45, text: "I'm too old now to look after the farm and everyone who counts on us." },
  { from: 45.4, to: 48, text: "Welcome home, bud." },
] as const;

export function arrivalLine(frame: number): string | null {
  const t = frame / ARRIVAL_FPS;
  return LINES.find((line) => t >= line.from && t < line.to)?.text ?? null;
}

/** Where boots meet the road, in the 640 x 360 world. High enough to clear Ray's speech box. */
export const GROUND = 301;

/** One continuous move on the road: from, to, then where it settles. The paintings are drawn at twice the world's
 * size, so every hold is at a zoom of 1 or 2, where their pixels land exactly on the film's. */
const START = { x: 320, y: 180, zoom: 1 };
const MOVES = [
  [8.7, 11.4, 233, 234, 2], // in to the door before the first step
  [12, 13.9, 240, 256, 2], // down the steps with the farmer
  [14.4, 18.4, 347, 270, 2], // the coach leaves and uncovers Ray
  [21.6, 25.6, 368, 270, 2], // along with them as they meet
  [33.4 + TALK_SECONDS, 37.8 + TALK_SECONDS, 320, 180, 1], // up and away to the farm
] as const;

export function arrivalCamera(t: number) {
  let { x, y } = START;
  let zoom = Math.log(START.zoom);
  let last = { ...START };
  for (const [from, to, nextX, nextY, nextZoom] of MOVES) {
    const u = Math.max(0, Math.min(1, (t - from) / (to - from)));
    const eased = smoothstep(u);
    x += (nextX - last.x) * eased;
    y += (nextY - last.y) * eased;
    zoom += Math.log(nextZoom / last.zoom) * eased;
    last = { x: nextX, y: nextY, zoom: nextZoom };
  }
  zoom = Math.max(1, Math.exp(zoom));
  // Stay on the painting, and hold the boots above the lower matte.
  x = Math.max(320 / zoom, Math.min(x, 640 - 320 / zoom));
  y = Math.max(180 / zoom, GROUND + 1 - 144 / zoom, Math.min(y, 360 - 180 / zoom));
  return { x, y, zoom };
}
