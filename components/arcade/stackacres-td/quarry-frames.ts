import type Phaser from "phaser";
import type { QuarrySpecies } from "@/lib/stackacres/hunting";
import { RIG_BOX, RigCanvas, drawQuarry, type QuarryPose } from "./quarry-rig";

/**
 * The woods' animals at map size, baked once from the rig (./quarry-rig.ts) into
 * one small sheet per kind and drawn as ordinary sprites from then on.
 */

export type QuarryLook = "antlers" | "plain" | "young";
export type QuarryAnim = "graze" | "look" | "alert" | "walk" | "run";

/** Map px per rig unit: a grown deer comes out about as long as the farm's own cows. */
const MAP_SCALE: Readonly<Record<QuarrySpecies, number>> = { deer: 0.4, boar: 0.4, rabbit: 0.42 };

const FRAMES: Readonly<Record<QuarryAnim, readonly QuarryPose[]>> = {
  graze: [{ stride: null, head: 0, alarm: 0, t: 1 }, { stride: null, head: 0.12, alarm: 0, t: 2.5 }],
  look: [{ stride: null, head: 1, alarm: 0.2, t: 1 }, { stride: null, head: 1, alarm: 0.2, t: 0.95 }],
  alert: [{ stride: null, head: 1, alarm: 1, t: 1 }],
  walk: Array.from({ length: 8 }, (_, i) => ({ stride: i / 8, head: 0.72, alarm: 0, t: 1 })),
  run: Array.from({ length: 6 }, (_, i) => ({ stride: null, bound: i / 6, head: 0.9, alarm: 1, t: 1 })),
};

export function quarrySheetKey(species: QuarrySpecies, look: QuarryLook): string {
  return `quarry:${species}:${look}`;
}

/** Bakes the sheet if it isn't there yet, and answers its key. */
export function ensureQuarrySheet(scene: Phaser.Scene, species: QuarrySpecies, look: QuarryLook): string {
  const key = quarrySheetKey(species, look);
  if (scene.textures.exists(key)) return key;
  const scale = MAP_SCALE[species];
  const w = Math.ceil(RIG_BOX[species].w * scale);
  const h = Math.ceil(RIG_BOX[species].h * scale);
  const poses = Object.entries(FRAMES).flatMap(([anim, list]) => list.map((pose, i) => ({ name: `${anim}_${i}`, pose })));
  const texture = scene.textures.createCanvas(key, w * poses.length, h);
  if (!texture) return key;
  const ctx = texture.getContext();
  const rig = new RigCanvas(w, h);
  poses.forEach(({ name, pose }, i) => {
    drawQuarry(rig, species, { ...pose, antlers: look === "antlers", young: look === "young" }, scale);
    const image = ctx.createImageData(w, h);
    image.data.set(rig.bytes);
    ctx.putImageData(image, w * i, 0);
    texture.add(name, 0, w * i, 0, w, h);
  });
  texture.refresh();
  texture.setFilter(0);
  return key;
}

/** The frame to show now. `ms` is time for a pose that breathes, `covered` map px walked for one that goes. */
export function quarryFrame(anim: QuarryAnim, ms: number, covered: number): string {
  if (anim === "walk") return `walk_${Math.floor(covered / 2.6) % 8}`;
  if (anim === "run") return `run_${Math.floor(covered / 9) % 6}`;
  if (anim === "alert") return "alert_0";
  return `${anim}_${Math.floor(ms / (anim === "graze" ? 460 : 1_300)) % 2}`;
}
