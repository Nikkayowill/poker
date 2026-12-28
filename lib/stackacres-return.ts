import { STACKACRES_SITE_ORIGIN } from "@/lib/stackacres/site";

/**
 * The "?from=stackacres" flag a card table is opened with from the Lantern Lounge. It is what puts the
 * "Return to Lounge" link on the lobby, so every URL the lobby or a table rewrites has to carry it along.
 * "?from=stackacres-site" is the same flag from the farm's own address, and leads back there.
 */

const FARM = "stackacres";
const FARM_SITE = "stackacres-site";

function returnFlag(search: string): string | null {
  const from = new URLSearchParams(search).get("from");
  return from === FARM || from === FARM_SITE ? from : null;
}

export function hasStackAcresReturn(search: string): boolean {
  return returnFlag(search) !== null;
}

export function cameFromFarmSite(search: string): boolean {
  return returnFlag(search) === FARM_SITE;
}

export function stackAcresReturnHref(search: string): string {
  return cameFromFarmSite(search) ? `${STACKACRES_SITE_ORIGIN}/?lounge=1` : "/games/stackacres?lounge=1";
}

/** `path` with the return flag added when the current visit has it. */
export function keepStackAcresReturn(path: string, search: string): string {
  const flag = returnFlag(search);
  if (!flag) return path;
  return `${path}${path.includes("?") ? "&" : "?"}from=${flag}`;
}
