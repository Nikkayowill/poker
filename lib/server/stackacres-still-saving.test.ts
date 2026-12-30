import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ensureProfile } from "./profile-store";
import { runStackAcresAction, type StackAcresActionResult } from "./stackacres/runner";
import { view } from "./stackacres/core";

/**
 * A request that outlives the browser's timeout is sent again under the same key while the first is still running.
 * The farm it reads then is from before the change, so the answer has to say so.
 */
describe("a resend that arrives while the first request is still saving", () => {
  it("is marked as still saving, and the finished action is not", async () => {
    const token = randomUUID();
    await ensureProfile(token);
    const key = randomUUID();
    let finish!: () => void;
    const held = new Promise<void>((resolve) => { finish = resolve; });
    let started!: () => void;
    const running = new Promise<void>((resolve) => { started = resolve; });
    let runs = 0;
    const run = async (): Promise<StackAcresActionResult> => {
      runs += 1;
      started();
      await held;
      return view(await ensureProfile(token), new Date());
    };

    const first = runStackAcresAction(token, key, "buy-feed", run);
    await running;
    const resend = await runStackAcresAction(token, key, "buy-feed", run);
    expect(resend.stillSaving).toBe(true);

    finish();
    expect((await first).stillSaving).toBeUndefined();
    expect((await runStackAcresAction(token, key, "buy-feed", run)).stillSaving).toBeUndefined();
    expect(runs).toBe(1);
  });
});
