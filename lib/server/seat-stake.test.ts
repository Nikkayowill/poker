import { randomUUID } from "crypto";
import { describe, expect, it, vi } from "vitest";
import { ensureProfile } from "./profile-store";
import { takeStakedSeat } from "./seat-stake";
import { TableNotJoinable } from "./seated-tables";

const STAKE = 500;

async function attempt(options: { claim: () => Promise<unknown>; seats?: () => Promise<{ playerId: string }[]>; opened?: boolean }) {
  const token = randomUUID();
  const before = await ensureProfile(token);
  const cancelEmpty = vi.fn(async () => true);
  const result = takeStakedSeat({
    profile: before,
    amount: STAKE,
    stakeId: `stake:${randomUUID()}`,
    reason: "test",
    purpose: "play",
    table: async () => ({ table: { id: "table" }, opened: options.opened ?? false }),
    claim: options.claim,
    seats: options.seats ?? (async () => []),
    cancelEmpty,
  });
  const outcome = await result.then(() => "seated", (error: Error) => error.message);
  const spent = before.goldBalance - (await ensureProfile(token)).goldBalance;
  return { outcome, spent, cancelEmpty, playerId: before.id };
}

const fails = (error: Error) => async () => { throw error; };

describe("taking a staked seat", () => {
  it("charges the stake for a seat", async () => {
    expect(await attempt({ claim: async () => undefined })).toMatchObject({ outcome: "seated", spent: STAKE });
  });

  it("refunds a refused seat, and clears a table nobody else can be at", async () => {
    const claim = fails(new TableNotJoinable("That table is full."));
    const joined = await attempt({ claim });
    expect(joined).toMatchObject({ outcome: "That table is full.", spent: 0 });
    expect(joined.cancelEmpty).not.toHaveBeenCalled();
    const opened = await attempt({ claim, opened: true });
    expect(opened.cancelEmpty).toHaveBeenCalledWith("table", opened.playerId);
  });

  it("refunds a claim that failed and was not saved", async () => {
    expect(await attempt({ claim: fails(new Error("timeout")) })).toMatchObject({ outcome: "timeout", spent: 0 });
  });

  it("keeps the stake of a claim that was saved but whose reply was lost", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await takeStakedSeat({
      profile,
      amount: STAKE,
      stakeId: `stake:${randomUUID()}`,
      reason: "test",
      purpose: "play",
      table: async () => ({ table: { id: "table" }, opened: false }),
      claim: fails(new Error("timeout")),
      seats: async () => [{ playerId: profile.id }],
      cancelEmpty: async () => true,
    });
    expect((await ensureProfile(token)).goldBalance).toBe(profile.goldBalance - STAKE);
  });

  it("leaves the stake to the reconcile cron when nobody can tell whether the seat was saved", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const lost = await attempt({ claim: fails(new Error("timeout")), seats: fails(new Error("down")) as never });
    expect(lost).toMatchObject({ outcome: "timeout", spent: STAKE });
    quiet.mockRestore();
  });
});
