/**
 * The wire contract for the farm's broadcast channel, shared with the browser.
 *
 * One thing publishes to `stackacres:<farm profile id>`: the Postgres trigger
 * `broadcast_stackacres_revision()`, which fires whenever a completed action bumps the farm's
 * revision. The payload is only that revision. A receiver that is behind refetches its own view
 * from the API, the same invalidation-ping design as lib/game/table-channel.ts, and for the same
 * reasons: the API is the one place a farm is read for its owner, and a public channel must carry
 * nothing worth reading.
 */

export const FARM_CHANGED = "STACKACRES_FARM_CHANGED";

export interface FarmChangedEvent {
  /** Envelope version, bumped only when a field changes meaning. */
  v: number;
  /** The farm's revision this signal announces. Monotonic per farm. */
  revision: number;
}

export function farmChannelName(farmProfileId: string): string {
  return `stackacres:${farmProfileId}`;
}

/** Reads a broadcast payload, or null when it carries no usable revision. Anyone can publish on a public channel, so what it says is a hint, never state. */
export function parseFarmChanged(payload: unknown): FarmChangedEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as { v?: unknown; revision?: unknown };
  const revision = typeof body.revision === "string" && body.revision.trim() !== "" ? Number(body.revision) : body.revision;
  if (typeof revision !== "number" || !Number.isFinite(revision) || revision < 0) return null;
  return { v: typeof body.v === "number" && Number.isFinite(body.v) ? body.v : 0, revision };
}

/**
 * Whether a signal means this screen is behind. A screen that already holds `held` (its own actions'
 * answers move it forward) has nothing to fetch for a revision at or below that.
 */
export function farmSignalIsAhead(event: FarmChangedEvent, held: number): boolean {
  return event.revision > held;
}
