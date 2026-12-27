import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { isBanned } from "./profile-store";
import { soloActionRoute, soloLobbyRoutes, versionSchema, wagerSchema } from "./solo-wager-routes";

vi.mock("./profile-store", async (original) => ({
  ...(await original<typeof import("./profile-store")>()),
  isBanned: vi.fn(async () => false),
}));

const service = {
  read: vi.fn(async () => ({ attempt: null })),
  resign: vi.fn(async () => ({ attempt: null })),
  toErrorResponse: () => NextResponse.json({ error: "boom" }, { status: 418 }),
};
const open = vi.fn(async () => ({}));
const play = vi.fn(async () => ({}));

const lobby = soloLobbyRoutes({ key: "test", service, start: wagerSchema, badStart: "Bad wager.", open });
const action = (banBlocksResign?: boolean) =>
  soloActionRoute({
    key: "test",
    service,
    move: z.object({ action: z.literal("tap"), version: versionSchema }),
    badMove: "Bad move.",
    play,
    banBlocksResign,
  });

function post(body: unknown) {
  return new NextRequest("https://stackchips.test/api/test", {
    method: "POST",
    headers: { cookie: `river_session=${randomUUID()}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isBanned).mockResolvedValue(false);
});

describe("solo wager routes", () => {
  it("passes a valid start and move to the service", async () => {
    expect((await lobby.POST(post({ wager: 500 }))).status).toBe(200);
    expect(open).toHaveBeenCalledWith(expect.any(String), { wager: 500 });
    expect((await action()(post({ action: "tap", version: 1 }))).status).toBe(200);
    expect(play).toHaveBeenCalledWith(expect.any(String), { action: "tap", version: 1 });
  });

  it("rejects a malformed body before the service sees it", async () => {
    for (const wager of [-5, 1.5, "500", undefined]) {
      const response = await lobby.POST(post({ wager }));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Bad wager." });
    }
    expect((await action()(post({ action: "tap", version: 0 }))).status).toBe(400);
    expect(open).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
  });

  it("stops a banned player from wagering or moving, but not from playing free or giving up", async () => {
    vi.mocked(isBanned).mockResolvedValue(true);
    expect((await lobby.POST(post({ wager: 500 }))).status).toBe(403);
    expect((await action()(post({ action: "tap", version: 1 }))).status).toBe(403);
    expect(open).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    expect((await lobby.POST(post({ wager: 0 }))).status).toBe(200);
    expect((await action()(post({ action: "resign" }))).status).toBe(200);
  });

  it("stops a banned player from cashing out where giving up pays", async () => {
    vi.mocked(isBanned).mockResolvedValue(true);
    expect((await action(true)(post({ action: "resign" }))).status).toBe(403);
    expect(service.resign).not.toHaveBeenCalled();
  });

  it("turns a thrown error into the service's own response", async () => {
    open.mockRejectedValueOnce(new Error("nope"));
    expect((await lobby.POST(post({ wager: 0 }))).status).toBe(418);
  });
});
