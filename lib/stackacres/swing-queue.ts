import { intentOf, type Action } from "./farm-actions";

/**
 * Swings at one tree, boulder or thing standing on land being cleared are a
 * run of quick presses at the same target. Each press is its own swing: it
 * shows on screen at once (./optimistic-actions.ts), and the requests go to the
 * server one after another, in the order they were pressed. Sent together they
 * would race the same row, and the server answers a lost race with a quiet
 * no-op, so a swing the player saw land would not count.
 *
 * Every other action keeps the old rule: a second press at something already on
 * its way is a duplicate and is dropped.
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

/**
 * Each queued swing's own in-flight name, so the swings in one queue don't take
 * each other's mark or retry key. `seq` only has to be unique while the page is open.
 */
export function queuedSwingIntent(target: string, seq: number): string {
  return `${target}#${seq}`;
}
