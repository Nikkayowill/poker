/** The guard dog: an animal that keeps the herd near it home at night. */

import { herdKey, herdPlacementProblem, type HerdPlacementProblem } from "./herd";

export const GUARD_DOG_GOLD = 20_000;

export const GUARD_DOG_CAP = 2;

export const GUARD_DOG_RANGE = 3;

export interface GuardDog {
  id: string;
  tx: number;
  ty: number;
}

export interface Square {
  readonly tx: number;
  readonly ty: number;
}

export function isGuarded(tx: number, ty: number, dogs: readonly Square[]): boolean {
  return dogs.some((dog) => Math.abs(dog.tx - tx) <= GUARD_DOG_RANGE && Math.abs(dog.ty - ty) <= GUARD_DOG_RANGE);
}

export function dogSquares(dogs: readonly GuardDog[], exceptId: string | null = null): Set<string> {
  const squares = new Set<string>();
  for (const dog of dogs) if (dog.id !== exceptId) squares.add(herdKey(dog.tx, dog.ty));
  return squares;
}

export type DogPlacementProblem = HerdPlacementProblem | "full";

export const DOG_PLACEMENT_MESSAGES: Record<DogPlacementProblem, string> = {
  off_yard: "Your dog goes on open grass in the yard.",
  bed: "There's a bed there.",
  fence: "There's a fence there.",
  occupied: "Something is already standing there.",
  full: `Two dogs is enough for one farm.`,
};

export const GUARD_DOG_COSTS = `A dog costs ${GUARD_DOG_GOLD.toLocaleString()} Gold.`;

export function dogPlacementProblem(
  tx: number,
  ty: number,
  taken: { beds: ReadonlySet<string>; fences: ReadonlySet<string>; animals: ReadonlySet<string> },
): DogPlacementProblem | null {
  return herdPlacementProblem(tx, ty, taken);
}
