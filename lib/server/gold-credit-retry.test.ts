import { beforeEach, describe, expect, it, vi } from "vitest";

const single = vi.fn();
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => { single: typeof single }>(() => ({ single }));
vi.mock("./supabase-admin", () => ({ adminClient: () => ({ rpc }) }));

import { creditGoldByProfileLedgered } from "./profile-store";

const down = { data: null, error: { message: "wallet down" } };
const paid = { data: { success: true, gold_balance: 900, already_applied: false }, error: null };

describe("a Gold credit the database drops", () => {
  beforeEach(() => vi.clearAllMocks());

  it("is retried under the same ledger id, so it cannot pay twice", async () => {
    single.mockResolvedValueOnce(down).mockResolvedValueOnce(down).mockResolvedValueOnce(paid);
    expect(await creditGoldByProfileLedgered("player", 500, "payout:1", "payout"))
      .toEqual({ success: true, goldBalance: 900, alreadyApplied: false });
    expect(rpc.mock.calls.map(([, args]) => args.p_correlation_id)).toEqual(["payout:1", "payout:1", "payout:1"]);
  });

  it("throws once every try has failed, so the caller can log what is owed", async () => {
    single.mockResolvedValue(down);
    await expect(creditGoldByProfileLedgered("player", 500, "payout:1", "payout")).rejects.toThrow("wallet down");
    expect(rpc).toHaveBeenCalledTimes(3);
  });
});
