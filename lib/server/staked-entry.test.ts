import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { POST as openCribbage } from "@/app/api/cribbage/route";
import { POST as openHeadsUp } from "@/app/api/heads-up/route";
import { POST as openDuel } from "@/app/api/pvp/[game]/route";
import { POST as openSitAndGo } from "@/app/api/sit-and-go/route";
import { banProfile, ensureProfile, linkProfileToUser } from "./profile-store";
import { refuseStakedEntry } from "./staked-entry";

function post(token: string, body: unknown): NextRequest {
  return new NextRequest("https://stackchips.test/api", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `river_session=${token}` },
    body: JSON.stringify(body),
  });
}

it.each([
  ["a heads-up table", (token: string) => openHeadsUp(post(token, { action: "quick-play", tier: "1k" }))],
  ["a Sit & Go table", (token: string) => openSitAndGo(post(token, { tier: "1k" }))],
  ["a cribbage table", (token: string) => openCribbage(post(token, { stake: 1000 }))],
  ["a duel", (token: string) => openDuel(post(token, { stake: 1000 }), { params: Promise.resolve({ game: "chess" }) })],
])("refuses a guest opening %s, and takes no Gold", async (_what, open) => {
  const token = randomUUID();
  const before = (await ensureProfile(token)).goldBalance;

  expect((await open(token)).status).toBe(403);
  expect((await ensureProfile(token)).goldBalance).toBe(before);
});

it("lets an account in, unless it is suspended", async () => {
  const token = randomUUID();
  await ensureProfile(token);
  const account = await linkProfileToUser(token, randomUUID());
  expect(await refuseStakedEntry(token)).toBeNull();

  await banProfile(account.id, true);
  expect((await refuseStakedEntry(token))?.status).toBe(403);
});
