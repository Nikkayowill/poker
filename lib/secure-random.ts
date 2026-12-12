import "server-only";
import { randomBytes } from "crypto";

/**
 * A drop-in for Math.random() that cannot be predicted from earlier results.
 * V8's Math.random is a small generator whose state can be worked out from a
 * few outputs, and one instance serves every player. Use this wherever the
 * roll decides something a player gains from: catches, crits, finds, contracts.
 */
export function secureRandom(): number {
  // 53 random bits, the same resolution as a double between 0 and 1.
  const bytes = randomBytes(7);
  const high = bytes.readUIntBE(0, 3) & 0x1fffff;
  const low = bytes.readUIntBE(3, 4);
  return (high * 2 ** 32 + low) / 2 ** 53;
}
