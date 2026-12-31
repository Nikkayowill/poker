import { describe, expect, it } from "vitest";
import { greeting } from "./people-life";

describe("the mark over someone's head when the farmer walks up", () => {
  it("is a heart from a friend and a note from anyone else", () => {
    expect([greeting(true, 10), greeting(false, 10)]).toEqual(["heart", "note"]);
  });

  it("says so when they have a part of their story to tell", () => {
    expect(greeting(true, 10, true)).toBe("exclaim");
  });

  it("is sleep at night, whatever else", () => {
    expect([greeting(true, 23, true), greeting(false, 3)]).toEqual(["sleep", "sleep"]);
  });
});
