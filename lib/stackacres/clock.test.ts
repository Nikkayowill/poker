import { describe, expect, it } from "vitest";
import {
  STACKACRES_DAY_MS,
  STACKACRES_HOUR_MS,
  WAKE_HOUR,
  canSleepAt,
  clockLabel,
  farmClockAt,
  gameHourAt,
  offsetAfterSleep,
} from "./clock";

const at = (hour: number, days = 1000) => days * STACKACRES_DAY_MS + hour * STACKACRES_HOUR_MS;

describe("gameHourAt", () => {
  it("runs one game day every 15 real minutes", () => {
    expect(STACKACRES_DAY_MS).toBe(15 * 60_000);
    expect(STACKACRES_HOUR_MS).toBe(37_500);
    expect(gameHourAt(at(0), 0)).toBe(0);
    expect(gameHourAt(at(12), 0)).toBe(12);
    expect(gameHourAt(at(12) + STACKACRES_DAY_MS, 0)).toBe(12);
  });

  it("adds the offset and wraps past midnight", () => {
    expect(gameHourAt(at(22), 4 * STACKACRES_HOUR_MS)).toBe(2);
    expect(gameHourAt(at(23.5), STACKACRES_HOUR_MS)).toBeCloseTo(0.5, 9);
  });

  it("handles negative moments and offsets", () => {
    expect(gameHourAt(-STACKACRES_HOUR_MS, 0)).toBe(23);
    expect(gameHourAt(at(1), -2 * STACKACRES_HOUR_MS)).toBe(23);
    expect(gameHourAt(0, -STACKACRES_DAY_MS * 5 - 6 * STACKACRES_HOUR_MS)).toBe(18);
  });
});

describe("canSleepAt", () => {
  it("allows 6 PM through the night until 6 AM", () => {
    for (const hour of [18, 19.5, 22, 23.99, 0, 3, 5.99]) expect(canSleepAt(hour)).toBe(true);
  });

  it("refuses by day", () => {
    for (const hour of [6, 6.01, 9, 12, 17.99]) expect(canSleepAt(hour)).toBe(false);
  });
});

describe("offsetAfterSleep", () => {
  it("wakes at exactly 6 AM, the next morning", () => {
    for (const hour of [18, 20.25, 22, 23.9, 0, 3, 5.5]) {
      const now = at(hour);
      const offset = offsetAfterSleep(now, 0);
      expect(gameHourAt(now, offset)).toBe(WAKE_HOUR);
      expect(offset).toBeGreaterThan(0);
    }
  });

  it("moves forward by the hours left until morning", () => {
    expect(offsetAfterSleep(at(22), 0)).toBe(8 * STACKACRES_HOUR_MS);
    expect(offsetAfterSleep(at(3), 0)).toBe(3 * STACKACRES_HOUR_MS);
  });

  it("works with odd real milliseconds and negative offsets", () => {
    const now = 1_790_000_123_457;
    const offset = offsetAfterSleep(now, -987_654);
    expect(gameHourAt(now, offset)).toBe(WAKE_HOUR);
    expect(offset).toBeGreaterThan(-987_654);
  });
});

describe("clockLabel", () => {
  it("rounds down to 10 game minutes", () => {
    expect(clockLabel(7 + 19 / 60)).toBe("7:10 AM");
    expect(clockLabel(7 + 9.99 / 60)).toBe("7:00 AM");
    expect(clockLabel(6 + 10 / 60)).toBe("6:10 AM");
    expect(clockLabel(23 + 59.9 / 60)).toBe("11:50 PM");
  });
});

describe("farmClockAt", () => {
  it("turns the hour and both days over together when a sleep moves the offset", () => {
    const night = at(22);
    expect(farmClockAt(night, 0)).toMatchObject({ hour: 22, day: 1000, growDay: 1000 });
    expect(farmClockAt(night, offsetAfterSleep(night, 0))).toEqual({ hour: WAKE_HOUR, day: 1001, growDay: 1001 });
  });

  it("keeps the day number of a sleep taken after midnight, and still turns the growing day", () => {
    const late = at(3);
    expect(farmClockAt(late, 0)).toMatchObject({ day: 1000, growDay: 999 });
    expect(farmClockAt(late, offsetAfterSleep(late, 0))).toEqual({ hour: WAKE_HOUR, day: 1000, growDay: 1000 });
  });
});
