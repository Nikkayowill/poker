export interface SeatArtCharacter {
  id: string;
  angles: readonly number[];
  /** The shared box this character's angles were normalised onto, in pixels
   *  of the art. Only the ratio matters -- drawn size comes from the camera. */
  box: { width: number; height: number };
}

export const SEAT_ART_CHARACTERS: readonly SeatArtCharacter[] = [
  { id: "character1", angles: [0, 20, 40] as const, box: { width: 334, height: 527 } },
  { id: "character10", angles: [0, 20, 40] as const, box: { width: 328, height: 513 } },
  { id: "character11", angles: [0, 20, 40] as const, box: { width: 322, height: 515 } },
  { id: "character12", angles: [0, 20, 40] as const, box: { width: 360, height: 533 } },
  { id: "character13", angles: [0, 20, 40] as const, box: { width: 372, height: 532 } },
  { id: "character14", angles: [0, 20, 40] as const, box: { width: 328, height: 526 } },
  { id: "character15", angles: [0, 20, 40] as const, box: { width: 298, height: 345 } },
  { id: "character16", angles: [0, 20, 40] as const, box: { width: 328, height: 512 } },
  { id: "character17", angles: [0, 20, 40] as const, box: { width: 374, height: 503 } },
  { id: "character18", angles: [0, 20, 40] as const, box: { width: 352, height: 510 } },
  { id: "character19", angles: [0, 20] as const, box: { width: 350, height: 491 } },
  { id: "character2", angles: [0, 20, 40] as const, box: { width: 328, height: 522 } },
  { id: "character20", angles: [0, 20] as const, box: { width: 316, height: 529 } },
  { id: "character21", angles: [0, 20] as const, box: { width: 318, height: 519 } },
  { id: "character22", angles: [0, 20] as const, box: { width: 322, height: 519 } },
  { id: "character23", angles: [0, 20] as const, box: { width: 330, height: 519 } },
  { id: "character24", angles: [0, 20] as const, box: { width: 320, height: 515 } },
  { id: "character25", angles: [0, 20] as const, box: { width: 430, height: 712 } },
  { id: "character26", angles: [0, 20, 40] as const, box: { width: 328, height: 520 } },
  { id: "character27", angles: [0, 20, 40] as const, box: { width: 336, height: 515 } },
  { id: "character28", angles: [0, 20, 40] as const, box: { width: 350, height: 578 } },
  { id: "character29", angles: [0, 20, 40] as const, box: { width: 352, height: 555 } },
  { id: "character3", angles: [0, 20, 40] as const, box: { width: 324, height: 526 } },
  { id: "character30", angles: [0, 20, 40] as const, box: { width: 336, height: 526 } },
  { id: "character31", angles: [0, 20, 40] as const, box: { width: 368, height: 511 } },
  { id: "character32", angles: [0, 20, 40] as const, box: { width: 338, height: 501 } },
  { id: "character4", angles: [0, 20, 40] as const, box: { width: 326, height: 518 } },
  { id: "character5", angles: [0, 20, 40] as const, box: { width: 334, height: 515 } },
  { id: "character6", angles: [0, 20, 40] as const, box: { width: 326, height: 511 } },
  { id: "character7", angles: [0, 20, 40] as const, box: { width: 354, height: 520 } },
  { id: "character8", angles: [0, 20, 40] as const, box: { width: 334, height: 483 } },
  { id: "character9", angles: [0, 20, 40] as const, box: { width: 324, height: 483 } },
] as const;
