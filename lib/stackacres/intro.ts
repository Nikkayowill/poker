export const INTRO_ASSETS = {
  valley: "/stackacres/films/valley.webp",
  coach: "/stackacres/films/coach.webp",
  porch: "/stackacres/films/porch.webp",
  title: "/brand/stackacres/wordmark.png",
  sound: "/stackacres/films/arrival.mp3",
  farmer: "/stackacres-td/characters/farmer.png",
  ray: "/stackacres-td/characters/ray.png",
} as const;

/** The save picker identifies an empty slot before selection creates the farm. ?intro=1 explicitly replays the film. */
export function introOwed(input: { newFarm: boolean; replay: boolean; off: boolean }): boolean {
  return input.replay || (input.newFarm && !input.off);
}

/** Appearance is shared by the account, but every new slot gets a chance to choose it. */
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
