import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { claimSeat, createGame } from "@/lib/game/engine";
import { TIER_CONFIG } from "@/lib/game/tiers";
import { createStoredGame, getStoredGame } from "@/lib/server/game-store";
import { adjustGold, ensureProfile, linkProfileToUser, banProfile } from "@/lib/server/profile-store";
import { findPendingTableInvite, respondToTableInvite } from "@/lib/server/table-invite-store";
import { POST } from "./route";

// These fixtures seat several guests together; the rule that forbids it has its own tests.
process.env.RIVER_GUESTS_SHARE_TABLES = "1";

vi.mock("@/lib/server/game-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/server/game-store")>();
  return { ...real, getStoredGame: vi.fn(real.getStoredGame) };
});
vi.mock("@/lib/server/table-invite-store", () => ({ findPendingTableInvite: vi.fn(), respondToTableInvite: vi.fn() }));

const BUY_IN = TIER_CONFIG["1k"].minBuyIn;

async function invited() {
  const [host, guest] = [randomUUID(), randomUUID()];
  const hostProfile = await ensureProfile(host);
  await ensureProfile(guest);
  const profile = await linkProfileToUser(guest, randomUUID());
  await adjustGold(profile.id, 50_000 - profile.goldBalance);
  const open = createGame(host, "Host", hostProfile, { isPrivate: true, tier: "1k", buyIn: BUY_IN });
  await createStoredGame(open);
  const seated = claimSeat(structuredClone(open), guest, profile, BUY_IN).state;
  vi.mocked(findPendingTableInvite).mockResolvedValue({ gameId: open.id } as never);
  vi.mocked(respondToTableInvite).mockResolvedValue({ status: "accepted", gameId: open.id } as never);
  const accept = () => {
    const id = randomUUID();
    return POST(
      new NextRequest(`https://stackchips.test/api/invites/${id}`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: `river_session=${guest}` },
        body: JSON.stringify({ action: "accept", buyIn: BUY_IN }),
      }),
      { params: Promise.resolve({ id }) },
    );
  };
  return { seated, open, accept, profileId: profile.id, gold: async () => (await ensureProfile(guest)).goldBalance };
}

it("charges a player who left the table between the two reads", async () => {
  const { seated, accept, gold } = await invited();
  vi.mocked(getStoredGame).mockResolvedValueOnce(seated);
  expect((await accept()).status).toBe(200);
  expect(await gold()).toBe(50_000 - BUY_IN);
});

it("charges nothing when the player sat down between the two reads", async () => {
  const { open, seated, accept, gold } = await invited();
  vi.mocked(getStoredGame).mockResolvedValueOnce(open).mockResolvedValueOnce(seated);
  expect((await accept()).status).toBe(200);
  expect(await gold()).toBe(50_000);
});

it("refuses a suspended player, and takes no Gold", async () => {
  const { accept, gold, profileId } = await invited();
  await banProfile(profileId, true);
  expect((await accept()).status).toBe(403);
  expect(await gold()).toBe(50_000);
});
