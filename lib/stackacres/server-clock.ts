/**
 * The server's time as this browser knows it. Every timer on the farm is written by the server, so comparing one with
 * the phone's own clock shows a crop as grown too early, or a day as over too late, whenever that clock is wrong.
 *
 * Only the browser sets this. It holds the difference, so it keeps ticking between answers.
 */
let skewMs = 0;

/** Call with the time an answer carries, as it arrives. The trip here leaves us slightly behind, never ahead. */
export function syncServerClock(serverNowMs: number): void {
  if (Number.isFinite(serverNowMs)) skewMs = serverNowMs - Date.now();
}

export function serverNow(): number {
  return Date.now() + skewMs;
}
