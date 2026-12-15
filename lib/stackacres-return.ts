/**
 * The "?from=stackacres" flag a card table is opened with from the Lantern Lounge. It is what puts the
 * "Return to Lounge" link on the lobby, so every URL the lobby or a table rewrites has to carry it along.
 */

const FLAG = "from=stackacres";

export function hasStackAcresReturn(search: string): boolean {
  return new URLSearchParams(search).get("from") === "stackacres";
}

/** `path` with the return flag added when the current visit has it. */
export function keepStackAcresReturn(path: string, search: string): string {
  if (!hasStackAcresReturn(search)) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${FLAG}`;
}
