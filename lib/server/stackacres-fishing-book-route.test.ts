import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { newBook, type FishingBook } from "@/lib/stackacres/fishing-trips";

const mock = vi.hoisted(() => ({
  token: vi.fn<() => string | null>(() => "session"),
  gate: vi.fn(async () => ({ access: true, banned: false })),
  farm: vi.fn(async () => ({ player: { id: "player" }, farmProfileId: "farm-1" })),
}));
vi.mock("server-only", () => ({}));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));
vi.mock("./session", () => ({ readSessionToken: mock.token }));
vi.mock("./rate-limit", () => ({ enforceRateLimit: async () => null }));
vi.mock("./stackacres-access", () => ({
  tokenHasStackAcresAccess: async () => (await mock.gate()).access,
  stackacresLocked: () => Response.json({ error: "locked" }, { status: 403 }),
}));
vi.mock("./profile-store", () => ({ ensurePlayerAndFarmSave: mock.farm, stackAcresActionGate: mock.gate }));

import { GET, POST } from "@/app/api/stackacres/fishing-book/route";
import { __resetStackAcresFishingBookForTest, readStackAcresFishingBook, writeStackAcresFishingBook } from "./stackacres-fishing-book-store";

const moment = { length: 446, hour: 13.5, day: 42, bank: "dock", rain: false, gear: "rod", depth: "midwater", bait: true, precision: true } as const;
const phone: FishingBook = { ...newBook(), memories: { trout: moment }, pinned: "trout", derbyBest: 640, chowders: 2 };
const computer: FishingBook = { ...newBook(), memories: { trout: { ...moment, length: 300 }, catfish: { ...moment, length: 700 } }, derbyBest: 900 };

const send = (body: unknown, raw?: string) => POST(new NextRequest("http://localhost/api/stackacres/fishing-book", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: raw ?? JSON.stringify(body),
}));
const read = () => GET(new NextRequest("http://localhost/api/stackacres/fishing-book"));

afterEach(() => {
  __resetStackAcresFishingBookForTest();
  vi.clearAllMocks();
  mock.token.mockReturnValue("session");
  mock.gate.mockResolvedValue({ access: true, banned: false });
  mock.farm.mockResolvedValue({ player: { id: "player" }, farmProfileId: "farm-1" });
});

describe("the fishing book kept with the farm", () => {
  it("is empty for a farm that has never saved one", async () => {
    expect(await (await read()).json()).toEqual({ book: null });
  });

  it("keeps the first book it is sent and hands it back", async () => {
    expect((await send({ book: phone })).status).toBe(200);
    expect((await (await read()).json()).book).toEqual(phone);
  });

  it("joins a second device's book with the first, losing nothing from either", async () => {
    await send({ book: phone });
    const answer = (await (await send({ book: computer })).json()) as { book: FishingBook };
    expect(answer.book.memories.trout?.length).toBe(446);
    expect(answer.book.memories.catfish?.length).toBe(700);
    expect(answer.book.derbyBest).toBe(900);
    expect(answer.book.chowders).toBe(2);
    expect((await (await read()).json()).book).toEqual(answer.book);
  });

  it("does not let an empty book from a new phone wipe the one kept", async () => {
    await send({ book: phone });
    const answer = (await (await send({ book: newBook() })).json()) as { book: FishingBook };
    expect(answer.book.memories.trout?.length).toBe(446);
    expect(answer.book.derbyBest).toBe(640);
  });

  it("writes nothing when the book sent adds nothing", async () => {
    await send({ book: phone });
    const before = await readStackAcresFishingBook("farm-1");
    await send({ book: phone });
    expect((await readStackAcresFishingBook("farm-1")).version).toBe(before.version);
  });

  it("keeps each farm's book apart", async () => {
    await send({ book: phone });
    mock.farm.mockResolvedValue({ player: { id: "player" }, farmProfileId: "farm-2" });
    expect(await (await read()).json()).toEqual({ book: null });
  });

  it("refuses anything that is not a fishing book, and anything too big to be one", async () => {
    for (const body of [{ book: { ...phone, derbyBest: -1 } }, { book: { ...phone, memories: { dragon: moment } } }, { book: null }, {}, []]) {
      expect((await send(body)).status).toBe(400);
    }
    expect((await send(null, "not json")).status).toBe(400);
    expect((await send(null, JSON.stringify({ book: phone, padding: "x".repeat(20_000) }))).status).toBe(400);
    expect((await readStackAcresFishingBook("farm-1")).book).toBeNull();
  });

  it("is closed to a visitor with no session, no access, or a banned account", async () => {
    mock.token.mockReturnValue(null);
    expect((await send({ book: phone })).status).toBe(403);
    expect((await read()).status).toBe(403);
    mock.token.mockReturnValue("session");
    mock.gate.mockResolvedValue({ access: false, banned: false });
    expect((await send({ book: phone })).status).toBe(403);
    expect((await read()).status).toBe(403);
    mock.gate.mockResolvedValue({ access: true, banned: true });
    expect((await send({ book: phone })).status).toBe(403);
    expect((await readStackAcresFishingBook("farm-1")).book).toBeNull();
  });
});

describe("the fishing book store", () => {
  it("refuses a write against a version that has moved on", async () => {
    expect(await writeStackAcresFishingBook("farm-9", 0, phone, new Date())).toBe(true);
    expect(await writeStackAcresFishingBook("farm-9", 0, computer, new Date())).toBe(false);
    expect((await readStackAcresFishingBook("farm-9")).book).toEqual(phone);
    expect(await writeStackAcresFishingBook("farm-9", 1, computer, new Date())).toBe(true);
    expect((await readStackAcresFishingBook("farm-9")).version).toBe(2);
  });
});
