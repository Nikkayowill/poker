import type { Gesture } from "./speech";

export type RayMood = "neutral" | "happy" | "sad" | "surprised" | "angry" | "tired";

export function rayPortrait(mood: RayMood): string {
  return `/stackacres-td/portraits/ray-${mood}.png`;
}

export function rayMoodGesture(mood: RayMood, nonce: number): { kind: Gesture; nonce: number } | null {
  if (mood === "happy") return { kind: "nod", nonce };
  if (mood === "sad" || mood === "angry") return { kind: "shake", nonce };
  return null;
}
