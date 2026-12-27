export const INTRO_MOVIE = "/stackacres/films/first-light.mp4";

/** A fresh farm has yet to claim Ray's seeds. ?intro=1 explicitly replays the film. */
export function introOwed(input: { newFarm: boolean; replay: boolean; off: boolean }): boolean {
  return input.replay || (input.newFarm && !input.off);
}
