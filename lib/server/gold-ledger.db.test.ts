import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { cosmetics, isPurchasable } from "@/lib/cosmetics/catalog";
import { TIER_CONFIG } from "@/lib/game/tiers";
import { checkAchievements } from "./achievement-store";
import { purchaseCosmetic } from "./cosmetics-store";
import { applyMissionEvent } from "./mission-store";
import { openTable, takeSeat } from "./paid-seat";
import { adjustGold, claimBackstopGold, ensureProfile, reconcileOrphanedGoldDebits } from "./profile-store";
import { recordSoloResult } from "./solo-earnings-store";
import { adminClient } from "./supabase-admin";
import { creditCashOut } from "./table-gold";

// Writes to the database, so it only ever runs against one on this machine. See `npm run test:db`.
const local = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");

describe.skipIf(!local)("the Gold ledger on Postgres", () => {
  async function player(gold: number) {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    // Set directly, so the ledger starts empty and must explain everything after.
    await adminClient()!.from("profiles").update({ gold_balance: gold }).eq("id", id);
    const ledger = async () => {
      const { data } = await adminClient()!.from("gold_ledger").select("amount, kind, reason").eq("profile_id", id);
      return data ?? [];
    };
    /** Every Gold move since the start is in the ledger, and each debit is confirmed so no sweep refunds it. */
    const expectExplained = async (reasons: string[]) => {
      const rows = await ledger();
      const moves = rows.filter((row) => row.kind !== "confirmed");
      expect(moves.map((row) => row.reason).sort()).toEqual([...reasons].sort());
      expect(moves.reduce((sum, row) => sum + row.amount, gold)).toBe((await ensureProfile(token)).goldBalance);
      expect(rows.length - moves.length).toBe(rows.filter((row) => row.kind === "debit").length);
    };
    return { token, id, expectExplained, profile: () => ensureProfile(token) };
  }

  it("explains table buy-ins, refunds and cash-outs", async () => {
    const host = await player(50_000);
    const buyIn = TIER_CONFIG["1k"].minBuyIn;
    const { state } = await openTable(host.token, await host.profile(), { isPrivate: true, tier: "1k", buyIn });
    await host.expectExplained(["table_buy_in"]);

    const late = await player(50_000);
    const archived = { ...structuredClone(state), status: "archived" as const };
    await expect(takeSeat(archived, late.token, await late.profile(), buyIn)).rejects.toThrow();
    await late.expectExplained(["table_buy_in", "table_buy_in_refund"]);
    expect((await late.profile()).goldBalance).toBe(50_000);

    await creditCashOut({ ownerToken: host.token, profileId: null }, 700, { id: state.id, version: 9 });
    await creditCashOut({ ownerToken: host.token, profileId: null }, 700, { id: state.id, version: 9 });
    await host.expectExplained(["table_buy_in", "cash_out"]);
  });

  it("explains the daily grant, and grants it once", async () => {
    const someone = await player(20_000);
    await adminClient()!.rpc("claim_daily_gold", { p_token: someone.token, p_amount: 1_000 });
    await adminClient()!.rpc("claim_daily_gold", { p_token: someone.token, p_amount: 1_000 });
    await someone.expectExplained(["daily_gold"]);
  });

  it("explains the low-balance top-up, and pays it once when asked twice at once", async () => {
    const broke = await player(100);
    const asked = await Promise.allSettled([1, 2, 3].map(() => claimBackstopGold(broke.token, 500)));
    expect(asked.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    await broke.expectExplained(["backstop"]);
  });

  it("explains cosmetics and admin corrections, including one clamped at zero", async () => {
    const item = cosmetics.find((cosmetic) => isPurchasable(cosmetic) && (cosmetic.price ?? 0) > 0)!;
    const buyer = await player(item.price! + 500);
    await purchaseCosmetic(buyer.token, await buyer.profile(), item.id);
    await expect(purchaseCosmetic(buyer.token, await buyer.profile(), item.id)).rejects.toThrow("already own");
    await buyer.expectExplained(["cosmetic_purchase"]);

    await adjustGold(buyer.id, 250);
    expect((await adjustGold(buyer.id, -10_000)).goldBalance).toBe(0);
    await buyer.expectExplained(["cosmetic_purchase", "admin_adjust", "admin_adjust"]);
  });

  it("explains mission, achievement and rank rewards", async () => {
    const someone = await player(5_000);
    await applyMissionEvent(someone.id, { kind: "puzzle_completed" });
    for (let win = 0; win < 6; win += 1) {
      const result = { game: "sudoku", correlationId: randomUUID(), wager: 15_000_000, payout: 150_000_000 };
      await recordSoloResult(someone.id, result);
      await recordSoloResult(someone.id, result);
    }
    await checkAchievements([someone.id]);
    const { data } = await adminClient()!.from("gold_ledger").select("reason").eq("profile_id", someone.id);
    const reasons = (data ?? []).map((row) => String(row.reason));
    expect(new Set(reasons)).toEqual(new Set(["achievement_reward", "mission_reward", "rank_reward"]));
    await someone.expectExplained(reasons);
  });

  it("leaves nothing here for the reconcile sweep to refund", async () => {
    expect(await reconcileOrphanedGoldDebits(-1)).toEqual({ found: 0, refunded: 0 });
  });
});
