/** Zero-based contact frames in the 24 fps cut. Each frame is 2,000 samples at 48 kHz.
 * Recut the matching impacts in arrival.mp3 whenever these cues change. */
export const ARRIVAL_FPS = 24;
export const ARRIVAL_SECONDS = 45;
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
