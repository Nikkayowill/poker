/** The public VAPID key. Empty turns push off; the private half stays in lib/server/push-service.ts. */
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || undefined;
