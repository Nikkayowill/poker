/** Per-profile invalidation: the event carries no content and clients refetch. */

export const NOTIFICATION_CREATED = "NOTIFICATION_CREATED";

export function notificationChannelName(profileId: string): string {
  return `notify:${profileId}`;
}
