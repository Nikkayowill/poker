/** Zero-based contact frames in the 24 fps cut. Each frame is 2,000 samples at 48 kHz.
 * Recut the matching impacts in arrival-seasons.mp3 whenever these cues change. */
import farmer from "@/public/stackacres-td/characters/farmer.json";
import ray from "@/public/stackacres-td/characters/ray.json";
import { STARTER_SEED_COUNT } from "./starter-seeds";
import { clamp01, smoothstep } from "./maths";

export const ARRIVAL_FPS = 24;
/** Ray’s dialogue extends the original cut by 338 frames. */
export const TALK_SECONDS = (2 * 169) / ARRIVAL_FPS;
export const ARRIVAL_SECONDS = 45 + TALK_SECONDS;
export const LANDINGS = {
  stairs: [276, 291, 306, 321], // two metal treads, then two gravel contacts
  farmer: [522, 534, 546, 558, 570, 582, 594, 606],
  ray: [540, 552, 564, 576],
} as const;

/** Ray's lines, shown in the same speech box he talks in on the farm. Seconds into the cut. */
const LINES = [
  { from: 19.2, to: 22.2, text: "There you are. Glad to see you!" },
  { from: 22.6, to: 26.5, text: "Bus is on time. I'm the one who's early." },
  { from: 26.9, to: 33.3, text: "We used to line that fence with baskets every morning. Fed half the town." },
  { from: 33.7, to: 39.2, text: "Can't do it alone these days. I'm glad you volunteered." },
  { from: 39.6, to: 45, text: `Left you a letter on the step. And ${STARTER_SEED_COUNT} radish seeds. That's a start.` },
  { from: 45.4, to: 48, text: "Welcome home, bud." },
] as const;

export function arrivalLine(frame: number): string | null {
  const t = frame / ARRIVAL_FPS;
  return LINES.find((line) => t >= line.from && t < line.to)?.text ?? null;
}

type Atlas = typeof farmer | typeof ray;

// Both the saved wardrobe and the default farmer use the same atlas layout.
// Ray's frames have been trimmed, so keep the original cell offsets with each pose.
function sequence(atlas: Atlas, name: string) {
  const tag = atlas.meta.frameTags.find(t => t.name === name)!;
  return Object.values(atlas.frames).slice(tag.from, tag.to + 1);
}

function idle(atlas: Atlas, name: string) {
  const poses = sequence(atlas, name);
  const duration = poses.reduce((sum, pose) => sum + pose.duration, 0);
  return (frame: number) => {
    let ms = (frame * 1000 / ARRIVAL_FPS) % duration;
    return poses.find(pose => (ms -= pose.duration) < 0)!;
  };
}

const walkDown = sequence(farmer, "walk_down");
const walkRight = sequence(farmer, "walk_right");
// The exporter spreads Ray's four poses across six cells, repeating the stand
// and the second plant. Give both steps the same amount of time.
const walkLeft = sequence(ray, "walk_left").filter((pose, i, poses) => {
  const previous = poses[i - 1]?.frame;
  return pose.frame.x !== previous?.x || pose.frame.y !== previous?.y;
});
const faceOut = idle(farmer, "idle_down");
const faceRay = idle(farmer, "idle_right");
const faceFarmer = idle(ray, "idle_left");
const farmerHome = idle(farmer, "idle_up");
const rayHome = idle(ray, "idle_up");
const UP_THE_HILL = 34 + TALK_SECONDS;

/** Both cycles start on a plant, with the other foot down halfway through. */
function stride(frame: number, contacts: readonly number[], poses: ReturnType<typeof sequence>) {
  const length = (contacts[1] - contacts[0]) * 2 / poses.length;
  if (frame < contacts[0] - length || frame >= contacts[contacts.length - 1] + (contacts[1] - contacts[0]) / 2) return null;
  const index = Math.floor((frame - contacts[0]) / length);
  return poses[(index + poses.length) % poses.length];
}

export function arrivalPoses(frame: number) {
  const t = frame / ARRIVAL_FPS;
  const down = frame < (LANDINGS.stairs[1] + LANDINGS.stairs[2]) / 2;
  return {
    farmer: stride(frame, LANDINGS.stairs, down ? walkDown : walkRight)
      ?? stride(frame, LANDINGS.farmer, walkRight)
      ?? (down ? faceOut : t >= UP_THE_HILL + 0.55 ? farmerHome : faceRay)(frame),
    ray: stride(frame, LANDINGS.ray, walkLeft) ?? (t >= UP_THE_HILL ? rayHome : faceFarmer)(frame),
  };
}

// The coach and the LPC cast play on a 640 × 360 stage in front of the
// farmhouse. Both canvases follow the same centre, including the final rise.
const STOP = { x: 304, y: 340, zoom: 1.25 };

export function homesteadShot(t: number) {
  const ease = (from: number, seconds: number) => smoothstep(clamp01((t - from) / seconds));
  const ride = 1 - ease(0, 5.6);
  const meet = ease(18, 8);
  const rise = ease(34 + TALK_SECONDS, 6);
  return {
    x: STOP.x + 76 * ride + 12 * meet + 4 * rise,
    y: STOP.y - 190 * ride + 12 * meet - 154 * rise,
    zoom: STOP.zoom + 0.25 * ride + 0.15 * meet - 0.3 * rise,
  };
}

export type HomesteadShot = ReturnType<typeof homesteadShot>;

export function arrivalCamera(t: number) {
  const shot = homesteadShot(t);
  return {
    x: 320 + (shot.x - STOP.x) * STOP.zoom,
    y: 180 + (shot.y - STOP.y) * STOP.zoom,
    zoom: shot.zoom / STOP.zoom,
  };
}
