import { describe, expect, it } from "vitest";
import { RESEND_WITHIN_MS, STILL_SAVING_WITHIN_MS, actionToSend, canResend } from "./sent-actions";

const seeds = (quantity: number) => ({ action: "buy-seed", crop: "carrot", quantity });
const held = { body: seeds(1), key: "first", at: 1_000 };
const next = () => "second";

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
