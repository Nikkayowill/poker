import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runRate, tapFile, TAPS, tapKind, type TapKind } from "./stackacres-taps";

/** An element that matches whichever of these selectors appear in what is asked of it. */
const element = (is: string[], attrs: Record<string, string> = {}, text = "") => ({
  getAttribute: (name: string) => attrs[name] ?? null,
  matches: (selector: string) => selector.split(", ").some((part) => is.includes(part)),
  textContent: text,
});

describe("tapKind", () => {
  it("gives a plain button the ordinary tap", () => {
    expect(tapKind(element([], {}, "Barn"))).toBe("tap");
    expect(tapKind(element([], {}, "Backpack"))).toBe("tap");
  });

  it("knows a way out by its label or its text", () => {
    expect(tapKind(element([], { "aria-label": "Close" }))).toBe("close");
    expect(tapKind(element([], {}, " Back "))).toBe("close");
    expect(tapKind(element([".modal-close"], {}, "×"))).toBe("close");
  });

  it("tells tabs, switches and main buttons apart", () => {
    expect(tapKind(element(['[role="tab"]']))).toBe("tab");
    expect(tapKind(element(["[aria-pressed]"]))).toBe("toggle");
    expect(tapKind(element([".sa-cta"], {}, "Buy"))).toBe("confirm");
  });

  it("refuses a disabled control even when it says Close", () => {
    expect(tapKind(element([":disabled"], {}, "Close"))).toBe("denied");
  });

  it("lets markup name its own sound and ignores a name it does not have", () => {
    expect(tapKind(element([], { "data-tap": "close" }))).toBe("close");
    expect(tapKind(element([], { "data-tap": "boom" }))).toBe("tap");
  });
});

it.each(Object.keys(TAPS) as TapKind[])("has a recording for %s", (kind) => {
  expect(existsSync(`public${tapFile(kind)}`)).toBe(true);
});

describe("runRate", () => {
  it("climbs an octave and comes back down", () => {
    const run = Array.from({ length: 11 }, (_, n) => runRate(n));
    expect(run[0]).toBe(1);
    expect(run[5]).toBe(2);
    expect(run[6]).toBeCloseTo(run[4]);
    expect(run[10]).toBe(1);
  });
});
