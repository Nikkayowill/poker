import { readFileSync, readdirSync } from "node:fs";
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

it("is the only clock the farm's screens hold server times against", () => {
  const phoneClock = /(energyAt|stackacresExchangeDay|stackacresUpkeepDay|spentTrees|spentStones|spentForage|setNow|setNowMs|setClock)\([^;\n]*(new Date\(\)|Date\.now\(\))/;
  const files = ["components/arcade/stackacres", "components/arcade/stackacres-td"].flatMap((folder) =>
    readdirSync(folder).filter((name) => /\.tsx?$/.test(name) && !name.includes(".test.")).map((name) => `${folder}/${name}`));
  expect(files.length).toBeGreaterThan(50);
  expect(files.filter((file) => phoneClock.test(readFileSync(file, "utf8")))).toEqual([]);
});
