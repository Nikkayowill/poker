import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/stackacres/fishing-book/route";
import { __resetStackAcresFishingBookForTest, readStackAcresFishingBook } from "@/lib/server/stackacres-fishing-book-store";
import { mergeBooks, newBook, parseBook, readBook, recordOuting, recordTag, sameBook, type FishingBook } from "./fishing-trips";

// Exercise the normal save route and its optimistic version check in memory.
vi.mock("@/lib/server/supabase-admin", () => ({ adminClient: () => null }));
vi.mock("@/lib/server/session", () => ({ readSessionToken: () => "session" }));
vi.mock("@/lib/server/rate-limit", () => ({ enforceRateLimit: async () => null }));
vi.mock("@/lib/server/stackacres-access", () => ({ stackacresLocked: () => Response.json({}, { status: 403 }) }));
vi.mock("@/lib/server/profile-store", () => ({
  stackAcresActionGate: async () => ({ access: true, banned: false }),
  ensurePlayerAndFarmSave: async () => ({ farmProfileId: "angler" }),
}));

afterEach(__resetStackAcresFishingBookForTest);

async function save(book: unknown) {
  const response = await POST(new NextRequest("http://localhost/api/stackacres/fishing-book", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ book }),
  }));
  expect(response.status).toBe(200);
  return (await response.json()).book as FishingBook;
}

// A pre-target save. The farm day in a memory or an unfinished derby is independent of the UTC day.
const old: FishingBook = {
  memories: { bluegill: {
    length: 292, day: 23, hour: 9, gear: "net", bank: "shore", depth: "surface",
    rain: false, bait: true, precision: false,
  } },
  pinned: "bluegill",
  releases: { harbour: { firstDay: 17, count: 2, rod: 85, net: 90 } },
  derby: { day: 24, rounds: [{ species: "bluegill", points: 270 }] },
  derbyBest: 840,
  chowders: 3,
  pots: { flats: { setAt: 0, tagged: 4 }, reef: { setAt: 12345, tagged: 1 } },
};
const today = { day: 20_800, species: "bluegill", bestMm: 241 } as const;
const tomorrow = { day: 20_801, species: "herring", bestMm: 181 } as const;
const current = { ...old, daily: today };

describe("daily fishing in the saved notebook", () => {
  it("reads an old book without crediting its lifetime memory and round-trips a new one", () => {
    for (const book of [old, current]) {
      expect(parseBook(book)).toEqual(book);
      expect(readBook(JSON.stringify(book))).toEqual(book);
      expect(sameBook(mergeBooks(book, newBook()), book)).toBe(true);
    }
    expect(sameBook(old, current)).toBe(false);
  });

  it.each([
    null, { ...today, bestMm: 301 }, { ...today, bestMm: 150.5 },
    { ...today, species: "herring" }, { ...today, day: "20800" },
  ])("discards only the malformed daily entry %j on either read path", (daily) => {
    const damaged = { ...old, daily };
    expect(parseBook(damaged)).toEqual(old);
    expect(readBook(JSON.stringify(damaged))).toEqual(old);
    expect(parseBook({ ...damaged, derbyBest: -1 })).toBeNull();
  });

  it("keeps the longest catch in either sync order while the pin and active derby remain local", () => {
    const longer = { ...today, bestMm: 267 };
    const desktop = { ...newBook(), daily: longer, derbyBest: 980 };
    expect(mergeBooks(current, desktop)).toEqual({ ...old, daily: longer, derbyBest: 980 });
    expect(mergeBooks(desktop, current)).toEqual({ ...old, daily: longer, derbyBest: 980, derby: null });
    expect(mergeBooks(old, current)).toEqual(current);
  });

  it("changes only the daily slot on rollover and ignores late, equal and damaged saves without writing", async () => {
    const next = { ...old, daily: tomorrow };
    expect(await save(old)).toEqual(old);
    expect(await save(current)).toEqual(current);
    expect(await save(next)).toEqual(next);
    const kept = await readStackAcresFishingBook("angler");
    expect(kept).toEqual({ book: next, version: 3 });
    for (const daily of [tomorrow, today, undefined, { ...tomorrow, bestMm: 165 }, { ...tomorrow, bestMm: 0 }]) {
      expect(await save({ ...old, daily })).toEqual(next);
    }
    expect(await readStackAcresFishingBook("angler")).toEqual(kept);
  });

  it("preserves the record through a release and a derby miss", () => {
    const tagged = recordTag(current, "lake", 25, "rod", 0.8);
    const missed = recordOuting(tagged, null);
    expect(missed).toEqual({
      ...old, daily: today,
      releases: { ...old.releases, lake: { firstDay: 25, count: 1, rod: 80, net: null } },
      derby: { day: 24, rounds: [...old.derby!.rounds, { species: null, points: 0 }] },
    });
  });
});
