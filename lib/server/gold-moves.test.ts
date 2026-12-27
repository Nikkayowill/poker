import { randomUUID } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimSeat, createGame } from "@/lib/game/engine";
import { TIER_CONFIG } from "@/lib/game/tiers";
import * as games from "./game-store";
import { cashOutSeat, payOwedGold, withBuyIn } from "./gold-moves";
import * as profiles from "./profile-store";
import { takeSeat } from "./table-entry";

vi.mock("./profile-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./profile-store")>();
  return {
    ...real,
    creditGoldByProfileLedgered: vi.fn(real.creditGoldByProfileLedgered),
    confirmGoldDebitLedgered: vi.fn(real.confirmGoldDebitLedgered),
  };
});
vi.mock("./game-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./game-store")>();
  return { ...real, persistSeatClaim: vi.fn(real.persistSeatClaim) };
});

const LOST = new Error("the answer was lost");
const BUY_IN = TIER_CONFIG["1k"].minBuyIn;
const credit = vi.mocked(profiles.creditGoldByProfileLedgered);
const realCredit = credit.getMockImplementation()!;

async function player() {
  const token = randomUUID();
  const profile = await profiles.ensureProfile(token);
  return { token, profile, gold: async () => (await profiles.ensureProfile(token)).goldBalance };
}

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.clearAllMocks();
  logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => logged.mockRestore());

describe("paying Gold a player is owed", () => {
  it("pays once when a credit lands but its answer is lost", async () => {
    const { profile, gold } = await player();
    credit.mockImplementationOnce(async (...args) => {
      await realCredit(...args);
      throw LOST;
    });
    expect(await payOwedGold(profile.id, 500, randomUUID(), "test")).toBe(profile.goldBalance + 500);
    expect(await gold()).toBe(profile.goldBalance + 500);
    expect(credit).toHaveBeenCalledTimes(2);
  });

  it("never throws, and logs what is needed to pay by hand", async () => {
    const { profile, gold } = await player();
    credit.mockRejectedValueOnce(LOST).mockRejectedValueOnce(LOST).mockRejectedValueOnce(LOST);
    expect(await payOwedGold(profile.id, 500, "debt-1", "test")).toBeNull();
    expect(await gold()).toBe(profile.goldBalance);
    expect(logged).toHaveBeenCalledWith(
      "gold.owed_credit_failed",
      expect.objectContaining({ profileId: profile.id, gold: 500, key: "debt-1" }),
    );
  });

  it("does nothing for a seat that left with no chips", async () => {
    const { token } = await player();
    expect(await cashOutSeat(token, 0, "empty")).toBeNull();
    expect(credit).not.toHaveBeenCalled();
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("buying in", () => {
  it("confirms a buy-in that worked, so the sweep leaves it alone", async () => {
    const { profile, gold } = await player();
    const { result, profile: after } = await withBuyIn(profile, 700, "test", async () => "sat");
    expect(result).toBe("sat");
    expect(after.goldBalance).toBe(profile.goldBalance - 700);
    expect(await gold()).toBe(profile.goldBalance - 700);
    expect(profiles.confirmGoldDebitLedgered).toHaveBeenCalledTimes(1);
  });

  it("never sits down a player who can't cover it", async () => {
    const { profile, gold } = await player();
    const sit = vi.fn();
    await expect(withBuyIn(profile, profile.goldBalance + 1, "test", sit)).rejects.toThrow("Not enough Gold.");
    expect(sit).not.toHaveBeenCalled();
    expect(await gold()).toBe(profile.goldBalance);
  });
});

describe("taking a seat", () => {
  async function table() {
    const host = await player();
    const game = createGame(host.token, "Host", host.profile, { isPrivate: true, tier: "1k", buyIn: BUY_IN });
    await games.createStoredGame(game);
    return (await games.getStoredGame(game.id))!;
  }

  it("gives the buy-in back when someone else changed the table first", async () => {
    const { token, profile, gold } = await player();
    const stale = await table();
    const other = await player();
    await takeSeat((await games.getStoredGame(stale.id))!, other.token, other.profile, BUY_IN);

    await expect(takeSeat(stale, token, profile, BUY_IN)).rejects.toThrow("The table changed");
    expect(await gold()).toBe(profile.goldBalance);
    expect((await games.getStoredGame(stale.id))!.seats.some((seat) => seat.ownerToken === token)).toBe(false);
  });

  it("keeps the seat and the charge when the save landed but its answer was lost", async () => {
    const { token, profile, gold } = await player();
    const real = vi.mocked(games.persistSeatClaim).getMockImplementation()!;
    vi.mocked(games.persistSeatClaim).mockImplementationOnce(async (...args) => {
      await real(...args);
      throw LOST;
    });
    const seated = await takeSeat(await table(), token, profile, BUY_IN);
    expect(seated.game.seats.filter((seat) => seat.ownerToken === token)).toHaveLength(1);
    expect(await gold()).toBe(profile.goldBalance - BUY_IN);
  });

  it("hands a seated player their own seat for nothing", async () => {
    const { token, profile, gold } = await player();
    const open = await table();
    const seated = claimSeat(open, token, profile, BUY_IN).state;
    expect((await takeSeat(seated, token, profile, BUY_IN)).profile).toBe(profile);
    expect(await gold()).toBe(profile.goldBalance);
  });
});
