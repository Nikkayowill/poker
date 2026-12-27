/** Per-profile invalidation, fired by the broadcast_pvp_signal() trigger. Carries no content. */

export const PVP_STATE_CHANGED = "PVP_STATE_CHANGED";

export function pvpChannelName(profileId: string): string {
  return `pvp:${profileId}`;
}
