/** How long after the last press the farm still counts as being played. A phone left on a table sleeps after this. */
export const AWAKE_FOR_MS = 3 * 60_000;

/** Whether the screen should be held awake: the farm is showing, and someone touched it lately. */
export function shouldStayAwake(nowMs: number, lastInputMs: number, visible: boolean): boolean {
  return visible && nowMs - lastInputMs < AWAKE_FOR_MS;
}
