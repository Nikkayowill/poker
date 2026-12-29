import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { createGame } from "@/lib/game/engine";
import { TIER_CONFIG } from "@/lib/game/tiers";
import { createStoredGame } from "@/lib/server/game-store";
import { ensureProfile, linkProfileToUser } from "@/lib/server/profile-store";
import { sendPushToProfile } from "@/lib/server/push-service";
import { POST } from "./route";

const scheduled = vi.hoisted(() => [] as (() => Promise<unknown>)[]);
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<unknown>) => { scheduled.push(task); },
}));
vi.mock("@/lib/server/push-service", () => ({ sendPushToProfile: vi.fn(async () => undefined) }));

beforeEach(() => {
  scheduled.length = 0;
  vi.clearAllMocks();
});

async function seatedHost() {
  const [host, guest] = [randomUUID(), randomUUID()];
  await ensureProfile(host);
  const profile = await linkProfileToUser(host, randomUUID());
  const friend = await ensureProfile(guest);
  const game = createGame(host, "Host", profile, { isPrivate: true, tier: "1k", buyIn: TIER_CONFIG["1k"].minBuyIn });
  await createStoredGame(game);
  const invite = async () => {
    const response = await POST(new NextRequest("https://stackchips.test/api/invites", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `river_session=${host}` },
      body: JSON.stringify({ profileId: friend.id, gameId: game.id }),
    }));
    for (const task of scheduled.splice(0)) await task();
    return response;
  };
  return { profile, friend, game, invite };
}

it("pushes one alert, and never the room code", async () => {
  const { profile, friend, game, invite } = await seatedHost();
  expect(await (await invite()).json()).toMatchObject({ status: "sent" });
  expect(await (await invite()).json()).toMatchObject({ status: "already_pending" });

  expect(sendPushToProfile).toHaveBeenCalledTimes(1);
  const [target, alert] = vi.mocked(sendPushToProfile).mock.calls[0];
  expect(target).toBe(friend.id);
  expect(alert.title).toContain(profile.displayName);
  expect(JSON.stringify(alert)).not.toContain(game.roomCode);
});

it("still sends the invite when the push service is down", async () => {
  const { invite } = await seatedHost();
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.mocked(sendPushToProfile).mockRejectedValueOnce(new Error("push is down"));
  expect((await invite()).status).toBe(200);
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});
