import { describe, expect, it } from "vitest";
import {
  parseEnabledFlag,
  readStoredPreference,
  writeStoredPreference,
  type PreferenceStorage,
} from "./stored-preference";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: PreferenceStorage & { snapshot(): Record<string, string> } = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    snapshot: () => Object.fromEntries(map),
  };
  return storage;
}

describe("parseEnabledFlag", () => {
  it("is on unless the stored value is exactly \"false\"", () => {
    expect(parseEnabledFlag("false")).toBe(false);
    expect(parseEnabledFlag("true")).toBe(true);
    expect(parseEnabledFlag(null)).toBe(true);
    expect(parseEnabledFlag("")).toBe(true);
    expect(parseEnabledFlag("False")).toBe(true);
    expect(parseEnabledFlag("0")).toBe(true);
  });
});

describe("readStoredPreference", () => {
  it("leaves a player with no stored value on the default, without writing", () => {
    const storage = fakeStorage();
    expect(
      readStoredPreference(storage, {
        key: "stackchips:sound-enabled",
        parse: parseEnabledFlag,
      }),
    ).toBe(true);
    expect(storage.snapshot()).toEqual({});
  });

  it("parses the default when storage is unavailable", () => {
    expect(readStoredPreference(null, { key: "any", parse: parseEnabledFlag })).toBe(true);
    expect(readStoredPreference(null, { key: "any", parse: (raw) => raw ?? "fallback" })).toBe(
      "fallback",
    );
  });
});

describe("writeStoredPreference", () => {
  it("persists the value", () => {
    const storage = fakeStorage();
    writeStoredPreference(storage, "stackchips:sound-enabled", "false");
    expect(storage.getItem("stackchips:sound-enabled")).toBe("false");
  });

  it("is a no-op without storage rather than a throw", () => {
    expect(() => writeStoredPreference(null, "k", "v")).not.toThrow();
  });

  it("swallows a storage that throws", () => {
    const throwing: PreferenceStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("QuotaExceededError");
      },
      removeItem: () => {},
    };
    expect(() => writeStoredPreference(throwing, "k", "v")).not.toThrow();
  });
});
