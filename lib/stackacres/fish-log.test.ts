import { describe, expect, it } from "vitest";
import { EMPTY_FISH_LOG, catchNews, kindsCaught, logCatch } from "./fish-log";

describe("the Fish Log", () => {
  it("counts each kind and keeps the longest", () => {
    let log = logCatch(EMPTY_FISH_LOG, "trout", 300);
    expect(catchNews(EMPTY_FISH_LOG, "trout", 300)).toBe("new");
    expect(catchNews(log, "trout", 250)).toBeNull();
    expect(catchNews(log, "trout", 301)).toBe("record");
    log = logCatch(logCatch(log, "trout", 420), "trout", 250);
    expect(log.trout).toEqual({ caught: 3, best: 420 });
    expect(kindsCaught(log)).toBe(1);
  });
});
