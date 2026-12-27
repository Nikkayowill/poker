/**
 * Invalidation only: the Postgres trigger broadcast_game_signal() publishes a version to `table:<gameId>`, and
 * clients refetch their filtered snapshot.
 */

export const TABLE_STATE_CHANGED = "TABLE_STATE_CHANGED";

/** Bump only when a field changes meaning. */
export const TABLE_EVENT_VERSION = 1;

export interface TableStateChangedEvent {
  v: number;
  version: number;
  /** When the signal row was written, or null from a v0 publisher. */
  updatedAt: string | null;
}

export function tableChannelName(gameId: string): string {
  return `table:${gameId}`;
}

export function tableStateChangedPayload(
  version: number,
  updatedAt: string | null,
): TableStateChangedEvent {
  return { v: TABLE_EVENT_VERSION, version, updatedAt };
}

function finiteVersion(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function parseTableStateChanged(
  payload: unknown,
): TableStateChangedEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as {
    v?: unknown;
    version?: unknown;
    updatedAt?: unknown;
    state?: unknown;
  };

  const nested = body.state && typeof body.state === "object"
    ? (body.state as { version?: unknown; updatedAt?: unknown })
    : null;

  const version = finiteVersion(body.version) ?? finiteVersion(nested?.version);
  if (version === null) return null;

  const rawUpdatedAt = body.updatedAt ?? nested?.updatedAt;
  return {
    v: finiteVersion(body.v) ?? 0,
    version,
    updatedAt: typeof rawUpdatedAt === "string" ? rawUpdatedAt : null,
  };
}
