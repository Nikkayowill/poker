export const CRIB_STATE_CHANGED = "CRIB_STATE_CHANGED";

export function cribLobbyChannelName(): string {
  return "crib:lobby";
}

export function cribTableChannelName(tableId: string): string {
  return `crib:${tableId}`;
}
