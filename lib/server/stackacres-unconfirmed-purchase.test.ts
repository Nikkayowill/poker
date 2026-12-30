import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { sendActionWithRetry } from "@/lib/stackacres/action-retry";

vi.mock("server-only", () => ({}));

const { ensureProfile } = await import("./profile-store");
const { runStackAcresAction } = await import("./stackacres/runner");
const { payForChange } = await import("./stackacres/payments");
const { viewAfresh } = await import("./stackacres/core");

const NOON = new Date("2026-12-30T12:00:00Z");

describe("a purchase nobody can confirm", () => {
  it("shows the player the warning, without the browser resending into a success", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const token = `unconfirmed-${randomUUID()}`;
    const before = (await ensureProfile(token)).goldBalance;
    const key = randomUUID();
    const change = vi.fn(async () => {
      throw new Error("no answer");
    });
    // The route's part: a refusal becomes its status and message.
    const send = async () => {
      try {
        const view = await runStackAcresAction(token, key, "buy", async (profileId) => {
          await payForChange(profileId, NOON, {
            gold: 100,
            reason: "stackacres_feed",
            short: "Not enough Gold.",
            change,
            landed: async () => null,
          });
          return viewAfresh(token, NOON);
        }, NOON);
        return Response.json(view);
      } catch (error) {
        const { status, message } = error as { status: number; message: string };
        return Response.json({ error: message }, { status });
      }
    };

    const { response, data, attempts } = await sendActionWithRetry<{ error?: string }>(send, { sleep: async () => {} });

    expect(attempts).toBe(1);
    expect(response.ok).toBe(false);
    expect(data.error).toContain("Couldn't confirm");
    expect(change).toHaveBeenCalledTimes(1);
    // Nobody can tell whether it landed, so the Gold stays spent.
    expect((await ensureProfile(token)).goldBalance).toBe(before - 100);
  });
});
