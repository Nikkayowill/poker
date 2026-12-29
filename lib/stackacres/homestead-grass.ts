/** Clear ground on the Homestead: where a bed, a fence or a building may go. */

import { HOMESTEAD_HOEABLE_ROWS, HOMESTEAD_MAP_WIDTH } from "./homestead-ground";

/** The washing line and the foot of the dock. waterfront.mjs draws them after the ground grid is made. */
const LAKE_LANDING: ReadonlySet<string> = new Set([15, 16, 17, 18, 19, 23, 24, 25].map((mx) => `${mx},9`));

export function isHomesteadGrass(mx: number, my: number): boolean {
  return mx < HOMESTEAD_MAP_WIDTH && HOMESTEAD_HOEABLE_ROWS[my]?.[mx] === "1" && !LAKE_LANDING.has(`${mx},${my}`);
}
