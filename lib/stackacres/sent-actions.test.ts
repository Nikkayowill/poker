import { describe, expect, it } from "vitest";
import { intentOf } from "./farm-actions";
import { RESEND_WITHIN_MS, STILL_SAVING_WITHIN_MS, actionToSend, canResend, retryIdentity, throttleSettlesAction } from "./sent-actions";

const seeds = (quantity: number) => ({ action: "buy-seed", crop: "carrot", quantity });
const held = { body: seeds(1), key: "first", at: 1_000 };
const next = () => "second";

describe("shop requests sharing a Buy button", () => {
  it.each([
    { action: "buy-feed", itemId: "feed_sack", quantity: 1 },
    { action: "buy-seed", crop: "wheat", quantity: 1 },
  ] as const)("keeps $action quantities separate while locking the whole row", (one) => {
    const two = { ...one, quantity: 2 };
    const intent = intentOf(one);
    expect(intentOf(two)).toBe(intent);
    expect(retryIdentity(intent, two)).not.toBe(retryIdentity(intent, one));
    expect(retryIdentity(intent, { ...one })).toBe(retryIdentity(intent, one));
  });
});

describe("a rate limit before key lookup", () => {
  it("settles a fresh refusal but leaves an automatic retry unconfirmed", () => {
    expect(throttleSettlesAction(held, undefined, 1)).toBe(true);
    expect(throttleSettlesAction(held, undefined, 2)).toBe(false);
  });

  it("keeps the same key when a new press or drain restarts the attempt count", () => {
    const retry = actionToSend(held, seeds(1), next, 5_000);
    expect(throttleSettlesAction(retry, held, 1)).toBe(false);
    expect(throttleSettlesAction({ ...retry, stillSaving: true }, held, 1)).toBe(false);
    expect(throttleSettlesAction(actionToSend(held, seeds(5), next, 5_000), held, 1)).toBe(true);
  });
});

describe("pressing again after an answer was lost", () => {
  it("sends the same ask under its first key", () => {
    expect(actionToSend(held, seeds(1), next, 5_000)).toBe(held);
  });

  it("treats a different amount as a new purchase", () => {
    expect(actionToSend(held, seeds(5), next, 5_000)).toEqual({ body: seeds(5), key: "second", at: 5_000 });
  });

  it("starts afresh before the server can forget the key", () => {
    expect(RESEND_WITHIN_MS).toBeLessThan(10 * 60_000);
    expect(canResend(held, held.at + RESEND_WITHIN_MS - 1)).toBe(true);
    expect(actionToSend(held, seeds(1), next, held.at + RESEND_WITHIN_MS).key).toBe("second");
  });

  it("doesn't trust an age from a clock that was set back", () => {
    expect(canResend(held, held.at - 1)).toBe(false);
  });

  it("holds an action the server is still saving for a shorter time, so a dead one cannot trap the player", () => {
    const saving = { ...held, stillSaving: true as const };
    expect(STILL_SAVING_WITHIN_MS).toBeLessThan(RESEND_WITHIN_MS);
    expect(actionToSend(saving, seeds(1), next, saving.at + STILL_SAVING_WITHIN_MS - 1)).toBe(saving);
    expect(actionToSend(saving, seeds(1), next, saving.at + STILL_SAVING_WITHIN_MS).key).toBe("second");
  });
});
