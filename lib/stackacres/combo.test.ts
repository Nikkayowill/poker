import { describe, expect, it } from "vitest";
import { COMBO_WINDOW_MS, nextCombo } from "./combo";

describe("nextCombo", () => {
  it("builds while picks land inside the window", () => {
    let state = nextCombo(null, 0);
    state = nextCombo(state, 1000);
    state = nextCombo(state, 1000 + COMBO_WINDOW_MS);
    expect(state.count).toBe(3);
  });

  it("starts over once the window has passed", () => {
    const state = nextCombo({ count: 5, at: 0 }, COMBO_WINDOW_MS + 1);
    expect(state).toEqual({ count: 1, at: COMBO_WINDOW_MS + 1 });
  });
});

