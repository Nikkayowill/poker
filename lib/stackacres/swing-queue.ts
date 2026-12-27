import { intentOf, type Action } from "./farm-actions";

/**
 * Sends queued swings one at a time. Together they would race the same row, and a lost race is a quiet no-op, so a
 * swing the player saw land would not count.
 */
export function queuedSwingTarget(action: Action): string | null {
  switch (action.action) {
    case "chop-tree":
    case "mine-stone":
    case "work-land":
      return intentOf(action);
    default:
      return null;
  }
}

/** Each queued swing's own in-flight name, so the swings in one queue don't take each other's mark or retry key. */
export function queuedSwingIntent(target: string, seq: number): string {
  return `${target}#${seq}`;
}
