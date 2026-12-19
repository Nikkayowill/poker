import type { Gesture } from "./speech";

/**
 * Ray's dialogue portrait. Every mood is the same Modern UI Portrait Generator face for now
 * (art/stackacres-td/portraits/portraits.py), the same as everyone else's.
 */

export const RAY_MOODS = ["neutral", "happy", "sad", "surprised", "angry", "tired"] as const;
export type RayMood = (typeof RAY_MOODS)[number];

export function rayPortrait(mood: RayMood): string {
  return `/stackacres-td/portraits/ray-${mood}.png`;
}

/** The nod or head shake a mood plays in the speech box, if any. */
export function rayMoodGesture(mood: RayMood, nonce: number): { kind: Gesture; nonce: number } | null {
  if (mood === "happy") return { kind: "nod", nonce };
  if (mood === "sad" || mood === "angry") return { kind: "shake", nonce };
  return null;
}
