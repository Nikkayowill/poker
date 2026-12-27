import { describe, expect, it } from "vitest";
import {
  parseTableStateChanged,
  tableChannelName,
} from "./table-channel";

describe("tableChannelName", () => {
  it("matches the topic the Postgres trigger publishes to", () => {
    expect(tableChannelName("2c9a0f5e-0000-4000-8000-000000000001"))
      .toBe("table:2c9a0f5e-0000-4000-8000-000000000001");
  });
});

describe("parseTableStateChanged", () => {
  it("reads the current flat envelope", () => {
    const payload = { v: 1, version: 42, updatedAt: "2026-07-31T12:00:00.000Z" };
    expect(parseTableStateChanged(payload)).toEqual({
      v: 1,
      version: 42,
      updatedAt: "2026-07-31T12:00:00.000Z",
    });
  });

  it("reads a bare {version} from a database that has not run the migration", () => {
    expect(parseTableStateChanged({ version: 7 })).toEqual({
      v: 0,
      version: 7,
      updatedAt: null,
    });
  });

  it("reads the nested shape the persistent worker used to send", () => {
    expect(
      parseTableStateChanged({
        type: "TABLE_STATE_CHANGED",
        tableId: "table-1",
        phase: "BettingRounds",
        state: { version: 9, updatedAt: "2026-07-31T12:00:00.000Z" },
      }),
    ).toEqual({ v: 0, version: 9, updatedAt: "2026-07-31T12:00:00.000Z" });
  });

  it("accepts a version encoded as a string", () => {
    expect(parseTableStateChanged({ v: 1, version: "12" })?.version).toBe(12);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a string", "TABLE_STATE_CHANGED"],
    ["an empty object", {}],
    ["a non-numeric version", { version: "soon" }],
    ["a NaN version", { version: Number.NaN }],
    ["an empty-string version", { version: "" }],
    ["a null nested state", { state: null }],
  ])("rejects %s", (_label, payload) => {
    expect(parseTableStateChanged(payload)).toBeNull();
  });

  it("prefers the top-level version when both shapes are present", () => {
    expect(
      parseTableStateChanged({ v: 1, version: 5, state: { version: 4 } })?.version,
    ).toBe(5);
  });

  it("ignores an updatedAt that is not a string", () => {
    expect(parseTableStateChanged({ v: 1, version: 3, updatedAt: 1700 })?.updatedAt)
      .toBeNull();
  });
});
