/**
 * The wire contract for the farm's broadcast channel. It is public, so it carries only a hint that something
 * changed; receivers refetch from the API.
 */

export const FARM_CHANGED = "STACKACRES_FARM_CHANGED";

export interface FarmChangedEvent {
  v: number;
  revision: number;
}

export function farmChannelName(farmProfileId: string): string {
  return `stackacres:${farmProfileId}`;
}

export function parseFarmChanged(payload: unknown): FarmChangedEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as { v?: unknown; revision?: unknown };
  const revision = typeof body.revision === "string" && body.revision.trim() !== "" ? Number(body.revision) : body.revision;
  if (typeof revision !== "number" || !Number.isFinite(revision) || revision < 0) return null;
  return { v: typeof body.v === "number" && Number.isFinite(body.v) ? body.v : 0, revision };
}

export function farmSignalIsAhead(event: FarmChangedEvent, held: number): boolean {
  return event.revision > held;
}
