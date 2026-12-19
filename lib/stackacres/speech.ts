/**
 * The speech box every StackAcres character talks in: who has a portrait sheet, which frames each animation plays,
 * and how fast a line types out. The sheets come from art/stackacres-td/portraits/portraits.py: ten 64 x 64 frames
 * a row, row 0 talking, row 1 nodding, row 2 shaking the head.
 *
 * Pure, so the timing can be tested without a clock. stackacres-speech.tsx runs it on animation frames.
 */

export const SPEAKERS = ["ray", "cora", "marlowe", "ivy", "pierre"] as const;
export type SpeakerId = (typeof SPEAKERS)[number];

export function isSpeaker(value: string): value is SpeakerId {
  return (SPEAKERS as readonly string[]).includes(value);
}

export function speakerSheet(id: SpeakerId): string {
  return `/stackacres-td/portraits/${id}-sheet.png`;
}

export type Gesture = "nod" | "shake";

/** One portrait frame: the sheet's row and column. */
export interface PortraitFrame {
  row: number;
  col: number;
}

export const REST: PortraitFrame = { row: 0, col: 0 };

/** How long each portrait frame holds. */
export const FRAME_MS = 100;
/** How long each letter takes to appear. Long lines speed up so none takes much more than two seconds to type. */
export const CHAR_MS = 28;
export const MAX_TYPE_MS = 2200;

/** The talking loop: the mouth moves from frame 2, and frames 4 to 9 repeat. */
const TALK_OPEN = [2, 3];
const TALK_LOOP = [4, 5, 6, 7, 8, 9];
const GESTURE_FRAMES: Record<Gesture, readonly number[]> = {
  nod: [1, 2, 3, 4, 5, 6, 7, 8],
  shake: [1, 2, 3, 4, 5, 6, 7, 8, 9],
};
const GESTURE_ROW: Record<Gesture, number> = { nod: 1, shake: 2 };

/** How long a card that closes itself stays up: long enough to type out and then read. */
export function readMs(text: string): number {
  return Math.min(2600 + text.length * 55, 10_000);
}

/** How long a line takes to type out in full. */
export function typingMs(text: string): number {
  return Math.min(text.length * CHAR_MS, MAX_TYPE_MS);
}

/** How many characters of `text` show `elapsed` ms after it started. */
export function charsShown(text: string, elapsed: number): number {
  const total = typingMs(text);
  if (elapsed >= total || total === 0) return text.length;
  return Math.max(0, Math.floor((elapsed / total) * text.length));
}

/** The talking frame `elapsed` ms into a line, or the resting face once it has finished typing. */
export function talkFrame(text: string, elapsed: number): PortraitFrame {
  if (elapsed >= typingMs(text)) return REST;
  const step = Math.floor(elapsed / FRAME_MS);
  if (step < TALK_OPEN.length) return { row: 0, col: TALK_OPEN[step] };
  return { row: 0, col: TALK_LOOP[(step - TALK_OPEN.length) % TALK_LOOP.length] };
}

/** How long a gesture plays. */
export function gestureMs(gesture: Gesture): number {
  return GESTURE_FRAMES[gesture].length * FRAME_MS;
}

/** The gesture's frame `elapsed` ms after it started, or null once it is over. */
export function gestureFrame(gesture: Gesture, elapsed: number): PortraitFrame | null {
  const frames = GESTURE_FRAMES[gesture];
  const step = Math.floor(elapsed / FRAME_MS);
  return step < frames.length ? { row: GESTURE_ROW[gesture], col: frames[step] } : null;
}
