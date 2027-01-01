export const INTRO_ASSETS = {
  valley: "/stackacres/films/valley.webp",
  coach: "/stackacres/films/coach.webp",
  porch: "/stackacres/films/porch.webp",
  title: "/brand/stackacres/wordmark.png",
  sound: "/stackacres/films/arrival-seasons.mp3",
  farmer: "/stackacres-td/characters/farmer.png",
  // The film's own copy of Ray, a plain grid of cells. The map's sheet of him is packed (trim_characters.py).
  ray: "/stackacres/films/ray.png",
} as const;

/**
 * The save picker identifies an empty slot before selection creates the farm. ?intro=1 explicitly replays the
 * film. 
 */
export function introOwed(input: { newFarm: boolean; replay: boolean; off: boolean }): boolean {
  return input.replay || (input.newFarm && !input.off);
}

interface SaveSlot {
  exists: boolean;
  lastPlayedAt: string | null;
  farmRevision: number;
}

/** Slot 1 holds a farm from the moment an account is made, so having a farm does not mean anyone has played it. */
export function neverPlayed(slot: SaveSlot): boolean {
  return !slot.exists || (slot.lastPlayedAt === null && slot.farmRevision === 0);
}

export function openingStep(input: {
  settled: boolean;
  chosen?: boolean;
  newSlot: boolean;
  creatorClosed: boolean;
  requestCreator: boolean;
  off: boolean;
  moviePending: boolean;
}) {
  if (!input.settled) return "loading";
  const needsCreator = input.requestCreator || (!input.off && (input.newSlot || !input.chosen));
  if (input.chosen !== undefined && !input.creatorClosed && needsCreator) return "creator";
  return input.moviePending ? "movie" : "farm";
}
