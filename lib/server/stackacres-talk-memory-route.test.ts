import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { FRESH_MEMORY, lineKey, type TalkRecord } from "@/lib/stackacres/talk/memory";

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

import { GET, POST } from "@/app/api/stackacres/talk-memory/route";
import { __resetStackAcresTalkMemoryForTest, readStackAcresTalkMemory, writeStackAcresTalkMemory } from "./stackacres-talk-memory-store";

const PATH = "http://localhost/api/stackacres/talk-memory";
const phone: TalkRecord = { ray: { ...FRESH_MEMORY, talks: 9, lastDay: 40, seen: [lineKey("a"), lineKey("b")] } };
const computer: TalkRecord = { ray: { ...FRESH_MEMORY, talks: 2, lastDay: 41, seen: [lineKey("c")] }, ivy: { ...FRESH_MEMORY, talks: 1, lastDay: 41, seen: [lineKey("x")] } };

const send = (body: unknown, raw?: string) => POST(new NextRequest(PATH, { method: "POST", body: raw ?? JSON.stringify(body) }));
const read = async () => (await (await GET(new NextRequest(PATH))).json()) as { talk: TalkRecord | null };
const version = async () => (await readStackAcresTalkMemory("farm-1"))?.version;

afterEach(() => {
  __resetStackAcresTalkMemoryForTest();
  mock.token.mockReturnValue("session");
  mock.gate.mockResolvedValue({ access: true, banned: false });
  mock.farm.mockResolvedValue({ player: { id: "player" }, farmProfileId: "farm-1" });
});

describe("what the town remembers, kept with the farm", () => {
  it("is empty until something is said, then reads back on another device", async () => {
    expect(await read()).toEqual({ talk: null });
    expect((await send({ talk: phone })).status).toBe(200);
    expect(await read()).toEqual({ talk: phone });
  });

  it("joins a second device with the first, and an empty one wipes nothing", async () => {
    await send({ talk: phone });
    const { talk } = (await (await send({ talk: computer })).json()) as { talk: TalkRecord };
    expect(talk).toEqual({ ray: { ...FRESH_MEMORY, talks: 9, lastDay: 41, seen: ["a", "b", "c"].map(lineKey) }, ivy: computer.ivy });
    await send({ talk: {} });
    expect(await read()).toEqual({ talk });
  });

  it("writes nothing when nothing is new", async () => {
    await send({ talk: phone });
    await send({ talk: phone });
    expect(await version()).toBe(1);
  });

  it("keeps each farm's memories apart", async () => {
    await send({ talk: phone });
    mock.farm.mockResolvedValue({ player: { id: "player" }, farmProfileId: "farm-2" });
    expect(await read()).toEqual({ talk: null });
  });

  it("never stores the words themselves", async () => {
    await send({ talk: { ray: { talks: 1, lastDay: 1, seen: ["Something somebody typed"] } } });
    expect(JSON.stringify(await read())).not.toContain("typed");
  });

  it("refuses what isn't a memory, or is far too big to be one", async () => {
    for (const body of [{ talk: null }, { talk: [] }, {}, null]) expect((await send(body)).status).toBe(400);
    expect((await send(null, "not json")).status).toBe(400);
    expect((await send(null, JSON.stringify({ talk: phone, padding: "x".repeat(40_000) }))).status).toBe(400);
    expect(await version()).toBe(0);
  });

  it("is closed without a session, without access, and to a banned account", async () => {
    mock.token.mockReturnValue(null);
    expect((await send({ talk: phone })).status).toBe(403);
    expect((await GET(new NextRequest(PATH))).status).toBe(403);
    mock.token.mockReturnValue("session");
    mock.gate.mockResolvedValue({ access: true, banned: true });
    expect((await send({ talk: phone })).status).toBe(403);
    mock.gate.mockResolvedValue({ access: false, banned: false });
    expect((await GET(new NextRequest(PATH))).status).toBe(403);
    expect(await version()).toBe(0);
  });

  it("refuses a write against a version that has moved on", async () => {
    expect(await writeStackAcresTalkMemory("farm-9", 0, phone, new Date())).toBe(true);
    expect(await writeStackAcresTalkMemory("farm-9", 0, computer, new Date())).toBe(false);
    expect(await writeStackAcresTalkMemory("farm-9", 1, computer, new Date())).toBe(true);
  });
});
