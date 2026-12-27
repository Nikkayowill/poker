import type { Gesture } from "./speech";

export const RAY_MOODS = ["neutral", "happy", "sad", "surprised", "angry", "tired"] as const;
export type RayMood = (typeof RAY_MOODS)[number];

export function rayPortrait(mood: RayMood): string {
  return `/stackacres-td/portraits/ray-${mood}.png`;
}

export function rayMoodGesture(mood: RayMood, nonce: number): { kind: Gesture; nonce: number } | null {
  if (mood === "happy") return { kind: "nod", nonce };
  if (mood === "sad" || mood === "angry") return { kind: "shake", nonce };
  return null;
}
