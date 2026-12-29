import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { POST as createTable } from "@/app/api/games/route";
import { POST as joinTable } from "@/app/api/games/join/route";
import { POST as quickPlay } from "@/app/api/games/quick-play/route";
import { createStoredGame, updateStoredGame } from "@/lib/server/game-store";
import { claimSeat, createGame } from "@/lib/game/engine";
import { ensureProfile, linkProfileToUser } from "./profile-store";

function post(token: string, body: unknown): NextRequest {
  return new NextRequest("https://stackchips.test/api/games", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `river_session=${token}` },
    body: JSON.stringify(body),
  });
}

async function player(registered: boolean) {
  const token = randomUUID();
  const guest = await ensureProfile(token);
  return { token, profile: registered ? await linkProfileToUser(token, randomUUID()) : guest };
}

async function privateTable(registered: boolean) {
  const host = await player(registered);
  const game = createGame(host.token, "Host", host.profile, { isPrivate: true });
  await createStoredGame(game);
  return game;
}

it.each([
  ["a guest joining a person", true, false],
  ["a person joining a guest", false, true],
])("refuses %s, and takes no Gold", async (_case, hostRegistered, joinerRegistered) => {
  const game = await privateTable(hostRegistered);
  const joiner = await player(joinerRegistered);

  expect((await joinTable(post(joiner.token, { code: game.roomCode }))).status).toBe(403);
  expect((await ensureProfile(joiner.token)).goldBalance).toBe(joiner.profile.goldBalance);
  expect(() => claimSeat(game, joiner.token, joiner.profile)).toThrow();
});

it("lets two accounts share a table", async () => {
  const game = await privateTable(true);
  const joiner = await player(true);
  expect((await joinTable(post(joiner.token, { code: game.roomCode }))).status).toBe(200);
});

it("moves a hand along for someone waiting to join when the host's browser is not", async () => {
  const game = await privateTable(true);
  game.seats[0].vpip = true;
  game.version += 1;
  await updateStoredGame(game, { type: "check" }, game.hostToken);
  const joiner = await player(true);
  const join = () => joinTable(post(joiner.token, { code: game.roomCode }));

  const waiting = await join();
  expect(waiting.status).toBe(409);
  expect(await waiting.json()).toMatchObject({ handInPlay: true });
  expect((await ensureProfile(joiner.token)).goldBalance).toBe(joiner.profile.goldBalance);

  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    let status = 409;
    for (let tries = 0; tries < 30 && status === 409; tries += 1) {
      vi.setSystemTime(Date.now() + 60_000);
      status = (await join()).status;
    }
    expect(status).toBe(200);
  } finally {
    vi.useRealTimers();
  }
});

it("does not let a guest host a private table", async () => {
  const guest = await player(false);
  expect((await createTable(post(guest.token, { name: "Guest", isPrivate: true }))).status).toBe(403);
});

it("gives each guest who presses Play a table of bots", async () => {
  const [first, second] = [await player(false), await player(false)];
  const a = await (await quickPlay(post(first.token, { name: "One" }))).json();
  const b = await (await quickPlay(post(second.token, { name: "Two" }))).json();
  expect(b.game.id).not.toBe(a.game.id);
});

it("seats two accounts who press Play together", async () => {
  const [first, second] = [await player(true), await player(true)];
  const a = await (await quickPlay(post(first.token, { name: "One", tier: "5k", buyIn: 5000 }))).json();
  const b = await (await quickPlay(post(second.token, { name: "Two", tier: "5k", buyIn: 5000 }))).json();
  expect(b.game?.id).toBe(a.game?.id);
});
