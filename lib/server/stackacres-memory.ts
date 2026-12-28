import "server-only";

/**
 * The farm's tables when there is no database: plain maps held on `globalThis`, so a hot reload in development
 * does not empty them. Tests clear them all with one call.
 */

type Table = { clear(): void } | unknown[];

declare global {
  var __riverRoomStackAcresMemory: Map<string, Table> | undefined;
}

const tables = (globalThis.__riverRoomStackAcresMemory ??= new Map<string, Table>());

/** The in-memory table of this name, made on first use. */
export function farmMemory<T extends Table>(name: string, make: () => T): T {
  const held = tables.get(name) as T | undefined;
  if (held) return held;
  const made = make();
  tables.set(name, made);
  return made;
}

export function clearFarmMemory(): void {
  for (const table of tables.values()) {
    if (Array.isArray(table)) table.length = 0;
    else table.clear();
  }
}
