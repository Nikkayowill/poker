import { describe, expect, it } from "vitest";
import { MUTE_KEY, moveOldSaves, OLD_ADDRESS_REDIRECT, PROGRESS_KEY } from "./old-name";
import { loadProgress } from "./progress";

function store(start: Record<string, string>) {
  const data = new Map(Object.entries(start));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const OLD_PROGRESS = "stackstrike:progress";
const OLD_MUTE = "stackstrike:muted";

describe("moveOldSaves", () => {
  it("carries scores and the sound setting saved under the old name over to the new one", () => {
    const saved = JSON.stringify({ runs: 9, bestWave: 14, bestScore: 5200, escapes: 2, medals: [] });
    const storage = store({ [OLD_PROGRESS]: saved, [OLD_MUTE]: "1" });
    moveOldSaves(storage);
    expect(Object.fromEntries(storage.data)).toEqual({ [PROGRESS_KEY]: saved, [MUTE_KEY]: "1" });
    expect(loadProgress(storage)).toMatchObject({ runs: 9, bestWave: 14, bestScore: 5200, escapes: 2 });
  });

  it("keeps a save already made under the new name, and clears the old one", () => {
    const storage = store({ [OLD_PROGRESS]: '{"runs":1}', [PROGRESS_KEY]: '{"runs":30}' });
    moveOldSaves(storage);
    expect(Object.fromEntries(storage.data)).toEqual({ [PROGRESS_KEY]: '{"runs":30}' });
  });

  it("does nothing the second time, for a new player, or with no storage", () => {
    const storage = store({ [PROGRESS_KEY]: '{"runs":3}' });
    moveOldSaves(storage);
    moveOldSaves(storage);
    expect(Object.fromEntries(storage.data)).toEqual({ [PROGRESS_KEY]: '{"runs":3}' });
    const empty = store({});
    moveOldSaves(empty);
    expect(empty.data.size).toBe(0);
    expect(() => moveOldSaves(null)).not.toThrow();
  });

  it("never throws when the browser blocks storage", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => undefined, removeItem: () => undefined };
    expect(() => moveOldSaves(blocked)).not.toThrow();
  });
});

describe("the old address", () => {
  it("sends the old page and its files to the new ones for good", () => {
    expect(OLD_ADDRESS_REDIRECT).toEqual({ source: "/stackstrike/:path*", destination: "/stackdead/:path*", permanent: true });
  });
});
