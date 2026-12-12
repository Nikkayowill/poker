import "server-only";
import { randomInt } from "crypto";

// 47 bits: the largest span randomInt takes is just under 2^48, and a double
// holds 47 bits with room to spare, so every value is exact and equally likely.
const RESOLUTION = 2 ** 47;

/**
 * A drop-in for Math.random() that cannot be predicted from earlier results.
 * V8's Math.random is a small generator whose state can be worked out from a
 * few outputs, and one instance serves every player. Use this wherever the
 * roll decides something a player gains from: catches, crits, finds, contracts.
 */
export function secureRandom(): number {
  return randomInt(0, RESOLUTION) / RESOLUTION;
}
