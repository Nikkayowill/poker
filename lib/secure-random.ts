import "server-only";
import { randomInt } from "crypto";

const RESOLUTION = 2 ** 47;

export function secureRandom(): number {
  return randomInt(0, RESOLUTION) / RESOLUTION;
}
