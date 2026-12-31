import type { Action } from "./farm-actions";

/** The server forgets a key after ten minutes. Past this, sending it again could count as a new action. */
export const RESEND_WITHIN_MS = 8 * 60_000;
/**
 * How long an action the server said it was still saving is held. A request that died on the server answers
 * "still saving" until its key expires, and the player must not wait that out to leave or to try again.
 */
export const STILL_SAVING_WITHIN_MS = 2 * 60_000;

export interface SentAction<T> {
  readonly body: T;
  readonly key: string;
  /** When it first went out, by this device's clock. */
  readonly at: number;
  /** The server has it and had not finished when last asked. */
  readonly stillSaving?: true;
}

/** Feed and seed orders lock the whole shop row, but each quantity needs its own unresolved key. */
export function retryIdentity(intent: string, body: Action): string {
  return body.action === "buy-feed" || body.action === "buy-seed" ? `${intent}:${body.quantity}` : intent;
}

export function canResend(sent: SentAction<unknown>, now: number): boolean {
  const age = now - sent.at;
  return age >= 0 && age < (sent.stillSaving ? STILL_SAVING_WITHIN_MS : RESEND_WITHIN_MS);
}

/**
 * The limiter runs before key lookup. A 429 rules out only this request. Attempt numbers
 * start over on each press or queue drain, even when the key is still awaiting an answer.
 */
export function throttleSettlesAction(sent: SentAction<unknown>, held: SentAction<unknown> | undefined, attempts: number): boolean {
  return attempts === 1 && sent.key !== held?.key;
}

/** The preview and the request must agree on whether a press repeats an unresolved action. */
export function isResend<T>(held: SentAction<T>, body: T, now: number): boolean {
  return canResend(held, now) && JSON.stringify(held.body) === JSON.stringify(body);
}

/** A different amount or place, or one too old to send again, is a new action. */
export function actionToSend<T>(held: SentAction<T> | undefined, body: T, newKey: () => string, now: number): SentAction<T> {
  if (held && isResend(held, body, now)) return held;
  return { body, key: newKey(), at: now };
}
