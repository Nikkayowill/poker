import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { stackacresExchangeDay } from "./exchange";
import { serverNow, syncServerClock } from "./server-clock";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  syncServerClock(Date.now());
  vi.useRealTimers();
});

it("follows the server when the phone's clock is wrong, and keeps ticking", () => {
  const server = Date.UTC(2026, 11, 28, 0, 5);
  vi.setSystemTime(server - 20 * 60_000);
  syncServerClock(server);
  expect(serverNow()).toBe(server);
  expect(stackacresExchangeDay(new Date(serverNow()))).toBe("2026-12-28");
  vi.advanceTimersByTime(90_000);
  expect(serverNow()).toBe(server + 90_000);
});

it("ignores a time it cannot read", () => {
  vi.setSystemTime(1_000_000);
  syncServerClock(1_000_000);
  syncServerClock(Number.NaN);
  expect(serverNow()).toBe(1_000_000);
});
