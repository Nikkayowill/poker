import { describe, expect, it } from "vitest";
import { formatStack } from "./stack-display";

describe("stack display preference", () => {
  it("formats in big blinds when on, dropping the decimal on a whole number", () => {
    expect(formatStack(12500, 100, true)).toBe("125 BB");
    expect(formatStack(1250, 100, true)).toBe("12.5 BB");
  });

  it("falls back to chips when there is no real big blind to divide by", () => {
    expect(formatStack(12500, 0, true)).toBe("12,500");
    expect(formatStack(12500, -5, true)).toBe("12,500");
  });
});
