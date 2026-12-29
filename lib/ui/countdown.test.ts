import { expect, it } from "vitest";
import { formatCountdown } from "./countdown";

it("pads the seconds, rounds up and never goes below zero", () => {
  expect(formatCountdown(65_000)).toBe("1:05");
  expect(formatCountdown(1)).toBe("0:01");
  expect(formatCountdown(-500)).toBe("0:00");
});
