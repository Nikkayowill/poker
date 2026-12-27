/**
 * When a tap crits, chain into other ready units in the same district. This only picks ids; each is still
 * collected through the server's guarded write.
 */

import { isMarketLivestock } from "./catalogue";
import type { StackAcresUnitSnapshot } from "./units";
import { stockZone } from "./world";
import type { ZoneId } from "./zones";

export const CASCADE_MAX_UNITS = 3;

export function findCascadeTargets(
  units: readonly StackAcresUnitSnapshot[],
  originZone: ZoneId,
  excludeIds: ReadonlySet<string>,
): string[] {
  return units
    .filter(
      (unit) =>
        unit.state === "ready" &&
        !isMarketLivestock(unit.stock) &&
        !excludeIds.has(unit.id) &&
        stockZone(unit.stock) === originZone,
    )
    .map((unit) => unit.id)
    .sort()
    .slice(0, CASCADE_MAX_UNITS);
}
