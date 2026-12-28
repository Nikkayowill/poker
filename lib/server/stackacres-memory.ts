import "server-only";

/**
 * The farm's tables when there is no database: plain maps held on `globalThis`, so a hot reload in development
 * does not empty them. Tests clear them all with one call.
 */

type Table = { clear(): void } | unknown[];

const tables = new Map<string, Table>();

declare global {
  var __riverRoomStackAcresHeld: Map<string, unknown> | undefined;
}

const kept = (globalThis.__riverRoomStackAcresHeld ??= new Map<string, unknown>());

/** A value kept across hot reloads under this name, made on first use. Each store empties its own in tests. */
export function heldMemory<T>(name: string, make: () => T): T {
  if (!kept.has(name)) kept.set(name, make());
  return kept.get(name) as T;
}

/** A main table: kept like `heldMemory`, and emptied by `clearFarmMemory`. */
export function farmMemory<T extends Table>(name: string, make: () => T): T {
  const made = heldMemory(name, make);
  tables.set(name, made);
  return made;
}

export function clearFarmMemory(): void {
  for (const table of tables.values()) {
    if (Array.isArray(table)) table.length = 0;
    else table.clear();
  }
}
