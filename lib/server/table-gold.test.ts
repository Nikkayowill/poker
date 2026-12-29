import { randomUUID } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { creditGoldByProfileLedgered, ensureProfile, setUnlimitedGold } from "./profile-store";
import { chargeBuyIn, creditCashOut, refundBuyIn } from "./table-gold";

vi.mock("./profile-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./profile-store")>();
  return { ...actual, creditGoldByProfileLedgered: vi.fn(actual.creditGoldByProfileLedgered) };
});

async function player() {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  return { token, profile, balance: async () => (await ensureProfile(token)).goldBalance };
}

describe("table Gold", () => {
  it("pays an account whose session changed after it left the seat", async () => {
    const { profile, balance } = await player();
    await creditCashOut({ ownerToken: randomUUID(), profileId: profile.id }, 300, { id: randomUUID(), version: 2 });
    expect(await balance()).toBe(2_300);
  });

  afterEach(() => vi.restoreAllMocks());

  it("charges a buy-in once and gives it back once", async () => {
    const { profile, balance } = await player();
    const buyIn = await chargeBuyIn(profile, 500);
    expect(buyIn.profile.goldBalance).toBe(1_500);
    expect(await balance()).toBe(1_500);

    expect((await refundBuyIn(buyIn))?.goldBalance).toBe(2_000);
    await refundBuyIn(buyIn);
    expect(await balance()).toBe(2_000);
  });

  it("refuses a buy-in the player cannot afford, and an amount that is not one", async () => {
    const { profile, balance } = await player();
    await expect(chargeBuyIn(profile, 5_000)).rejects.toThrow("Not enough Gold.");
    await expect(chargeBuyIn(profile, 0)).rejects.toThrow("Invalid Gold amount.");
    await expect(chargeBuyIn(profile, -50)).rejects.toThrow("Invalid Gold amount.");
    expect(await balance()).toBe(2_000);
  });

  it("never moves an unlimited balance, so buying in and cashing out cannot mint", async () => {
    const { token, profile, balance } = await player();
    await setUnlimitedGold(profile.id, true);
    const unlimited = await ensureProfile(token);
    expect((await chargeBuyIn(unlimited, 40_000)).profile.goldBalance).toBe(2_000);
    await creditCashOut({ ownerToken: token, profileId: null }, 40_000, { id: randomUUID(), version: 2 });
    expect(await balance()).toBe(2_000);
  });

  it("pays a cash-out once per release, and again for a later one at the same table", async () => {
    const { token, balance } = await player();
    const id = randomUUID();
    await creditCashOut({ ownerToken: token, profileId: null }, 300, { id, version: 4 });
    await creditCashOut({ ownerToken: token, profileId: null }, 300, { id, version: 4 });
    expect(await balance()).toBe(2_300);
    await creditCashOut({ ownerToken: token, profileId: null }, 300, { id, version: 9 });
    expect(await balance()).toBe(2_600);
  });

  it("answers null when a payout is lost, and creates no profile for a token it does not know", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { token, balance } = await player();
    vi.mocked(creditGoldByProfileLedgered).mockRejectedValueOnce(new Error("wallet down"));
    expect(await creditCashOut({ ownerToken: token, profileId: null }, 300, { id: randomUUID(), version: 2 })).toBeNull();
    expect(await balance()).toBe(2_000);
    expect(await creditCashOut({ ownerToken: randomUUID(), profileId: null }, 300, { id: randomUUID(), version: 2 })).toBeNull();
  });
});
