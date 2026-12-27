export const HEADS_UP_STATE_CHANGED = "HEADS_UP_STATE_CHANGED";

export function headsUpChannelName(profileId: string): string {
  return `hu:${profileId}`;
}
