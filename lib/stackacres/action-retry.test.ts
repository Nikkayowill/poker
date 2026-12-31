import { describe, expect, it, vi } from "vitest";
import { sendActionWithRetry } from "./action-retry";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const noSleep = () => Promise.resolve();

describe("sendActionWithRetry", () => {
  it("returns the first answer without retrying", async () => {
    const send = vi.fn().mockResolvedValue(json({ ok: 1 }));
    const result = await sendActionWithRetry<{ ok: number }>(send, { sleep: noSleep });
    expect(result.data).toEqual({ ok: 1 });
    expect(result.attempts).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("retries a dropped connection and reports the attempt number", async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(json({ ok: 2 }));
    const result = await sendActionWithRetry<{ ok: number }>(send, { sleep: noSleep });
    expect(result.data).toEqual({ ok: 2 });
    expect(result.attempts).toBe(2);
    expect(send.mock.calls.map((call) => call[0])).toEqual([1, 2]);
  });

  it("retries a gateway error and an unparseable body", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(new Response("bad gateway", { status: 502 }))
      .mockResolvedValueOnce(new Response("<html>", { status: 200 }))
      .mockResolvedValueOnce(json({ ok: 3 }));
    const result = await sendActionWithRetry<{ ok: number }>(send, { sleep: noSleep });
    expect(result.attempts).toBe(3);
  });

  it("does not retry a refusal", async () => {
    const send = vi.fn().mockResolvedValue(json({ error: "no" }, 400));
    const result = await sendActionWithRetry<{ error: string }>(send, { sleep: noSleep });
    expect(result.response.status).toBe(400);
    expect(result.data.error).toBe("no");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not retry a 429", async () => {
    const send = vi.fn().mockResolvedValue(new Response("", { status: 429 }));
    const result = await sendActionWithRetry(send, { sleep: noSleep });
    expect(result.response.status).toBe(429);
    expect(result.attempts).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("stops at a 429 without losing an earlier still-saving signal", async () => {
    const onStillSaving = vi.fn();
    const send = vi.fn()
      .mockRejectedValueOnce(new TypeError("lost reply"))
      .mockResolvedValueOnce(json({ stillSaving: true }))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "7" } }));
    const result = await sendActionWithRetry(send, { sleep: noSleep, onStillSaving });
    expect(result.response.status).toBe(429);
    expect(result.response.headers.get("Retry-After")).toBe("7");
    expect(result.attempts).toBe(3);
    expect(onStillSaving).toHaveBeenCalledOnce();
  });

  it("remembers a slow save even if the remaining replies are lost", async () => {
    const onStillSaving = vi.fn();
    const send = vi.fn()
      .mockResolvedValueOnce(json({ stillSaving: true }))
      .mockRejectedValue(new TypeError("network"));
    await expect(sendActionWithRetry(send, { sleep: noSleep, onStillSaving })).rejects.toThrow("network");
    expect(onStillSaving).toHaveBeenCalledOnce();
  });

  it("throws the last error once the retries run out", async () => {
    const send = vi.fn().mockRejectedValue(new TypeError("network"));
    await expect(sendActionWithRetry(send, { sleep: noSleep })).rejects.toThrow("network");
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("asks again while the first request is still saving", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(json({ stillSaving: true }))
      .mockResolvedValueOnce(json({ ok: 4 }));
    const result = await sendActionWithRetry<{ ok: number }>(send, { sleep: noSleep });
    expect(result.data).toEqual({ ok: 4 });
    expect(result.attempts).toBe(2);
  });

  it("hands back the still-saving answer once the tries run out", async () => {
    const send = vi.fn(async () => json({ stillSaving: true }));
    const result = await sendActionWithRetry<{ stillSaving?: boolean }>(send, { sleep: noSleep });
    expect(result.data.stillSaving).toBe(true);
    expect(send).toHaveBeenCalledTimes(3);
  });
});
