import type { RandomInt } from "@/lib/game/deck";
import { mulberry32 } from "@/lib/seeded-random";

export type { RandomInt } from "@/lib/game/deck";

const UINT32_RANGE = 2 ** 32;

export const secureRandomInt: RandomInt = (maxExclusive) => {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > UINT32_RANGE) {
    throw new Error("secureRandomInt needs a whole number range between 1 and 2^32.");
  }
  const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
  const buffer = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buffer);
    const value = buffer[0];
    if (value < limit) return value % maxExclusive;
  }
};

export function seededRandomInt(seed: number): RandomInt {
  const random = mulberry32(seed);
  return (maxExclusive) => Math.floor(random() * maxExclusive);
}

export function shuffleWith<T>(items: readonly T[], randomInt: RandomInt): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const a = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = a;
  }
  return copy;
}
