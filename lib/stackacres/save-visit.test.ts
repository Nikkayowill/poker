import { afterEach, describe, expect, it, vi } from "vitest";
import { dropCachedStackAcresView } from "./save-visit";

describe("a farm save that is gone", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("takes all of its browser storage with it, and no other save's", () => {
    const gone = "2:11111111-1111-4111-8111-111111111111";
    const kept = "1:22222222-2222-4222-8222-222222222222";
    const keysFor = (save: string) => [
      `stackacres-view:${save}`,
      `stackacres-talk-v1:${save}`,
      `sa-fishing-best:profile:${save}`,
      `sa-fishing-book:v1:profile:${save}`,
      `sa-hunting:v1:profile:${save}`,
    ];
    const store = new Map([...keysFor(gone), ...keysFor(kept), "sa-hunt-weapon", "soundMuted"].map((key) => [key, "1"]));
    vi.stubGlobal("window", {
      localStorage: {
        get length() {
          return store.size;
        },
        key: (i: number) => [...store.keys()][i] ?? null,
        removeItem: (key: string) => store.delete(key),
      },
    });

    dropCachedStackAcresView(gone);

    expect([...store.keys()]).toEqual([...keysFor(kept), "sa-hunt-weapon", "soundMuted"]);
  });
});
