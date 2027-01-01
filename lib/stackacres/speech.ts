/**
 * The speech box every StackAcres character talks in: who has a portrait sheet, which frames each animation plays,
 * and how fast a line types out.
 */

const SPEAKERS = [
  "ada", "bruno", "cole", "cora", "dale", "dev", "dutch", "earl", "elsie",
  "farmer", "felix", "gemma", "gus", "hank", "hugo", "ines", "iris", "ivy",
  "jonah", "june", "kiko", "kofi", "lena", "lucia", "luis", "mabel", "marlowe",
  "maya", "ned", "nell", "noor", "olive", "omar", "otto", "pablo", "pierre",
  "postman", "priya", "quinn", "ravi", "ray", "rhea", "rocco", "rosa", "sade",
  "sam", "theo", "tilly", "tomas", "uma", "vince", "winnie", "wren", "yusuf",
  "zeke",
] as const;
export type SpeakerId = (typeof SPEAKERS)[number];

export function isSpeaker(value: string): value is SpeakerId {
  return (SPEAKERS as readonly string[]).includes(value);
}

export function speakerSheet(id: SpeakerId): string {
  return `/stackacres-td/portraits/${id}-sheet.png`;
}

export type Gesture = "nod" | "shake";

interface PortraitFrame {
  row: number;
  col: number;
}

export const REST: PortraitFrame = { row: 0, col: 0 };

const FRAME_MS = 100;
const CHAR_MS = 28;
const MAX_TYPE_MS = 2200;

const TALK_OPEN = [2, 3];
const TALK_LOOP = [4, 5, 6, 7, 8, 9];
const GESTURE_FRAMES: Record<Gesture, readonly number[]> = {
  nod: [1, 2, 3, 4, 5, 6, 7, 8],
  shake: [1, 2, 3, 4, 5, 6, 7, 8, 9],
};
const GESTURE_ROW: Record<Gesture, number> = { nod: 1, shake: 2 };

export function readMs(text: string): number {
  return Math.min(2600 + text.length * 55, 10_000);
}

export function typingMs(text: string): number {
  return Math.min(text.length * CHAR_MS, MAX_TYPE_MS);
}

export function charsShown(text: string, elapsed: number): number {
  const total = typingMs(text);
  if (elapsed >= total || total === 0) return text.length;
  return Math.max(0, Math.floor((elapsed / total) * text.length));
}

export function talkFrame(text: string, elapsed: number): PortraitFrame {
  if (elapsed >= typingMs(text)) return REST;
  const step = Math.floor(elapsed / FRAME_MS);
  if (step < TALK_OPEN.length) return { row: 0, col: TALK_OPEN[step] };
  return { row: 0, col: TALK_LOOP[(step - TALK_OPEN.length) % TALK_LOOP.length] };
}

export function gestureMs(gesture: Gesture): number {
  return GESTURE_FRAMES[gesture].length * FRAME_MS;
}

export function gestureFrame(gesture: Gesture, elapsed: number): PortraitFrame | null {
  const frames = GESTURE_FRAMES[gesture];
  const step = Math.floor(elapsed / FRAME_MS);
  return step < frames.length ? { row: GESTURE_ROW[gesture], col: frames[step] } : null;
}
