/** Keeps the townspeople's speech bubbles from covering each other. */

export interface SpeechBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const GAP = 4;

export function hasRoomToSpeak(box: SpeechBox, showing: readonly SpeechBox[]): boolean {
  return !showing.some(
    (other) =>
      box.left < other.left + other.width + GAP &&
      other.left < box.left + box.width + GAP &&
      box.top < other.top + other.height + GAP &&
      other.top < box.top + box.height + GAP,
  );
}
