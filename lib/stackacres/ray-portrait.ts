/**
 * Ray's dialogue portrait, one per mood. Drawn over a PixelLab bust made from his LimeZu sprite
 * (art/stackacres-td/portraits/ray_moods.py), so only the face changes between them.
 */

export const RAY_MOODS = ["neutral", "happy", "sad", "surprised", "angry", "tired"] as const;
export type RayMood = (typeof RAY_MOODS)[number];

export function rayPortrait(mood: RayMood): string {
  return `/stackacres-td/portraits/ray-${mood}.png`;
}
