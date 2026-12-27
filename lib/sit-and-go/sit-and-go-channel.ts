export const SNG_STATE_CHANGED = "SNG_STATE_CHANGED";

export function sitAndGoLobbyChannelName(): string {
  return "sng:lobby";
}

export function sitAndGoTableChannelName(tableId: string): string {
  return `sng:${tableId}`;
}
