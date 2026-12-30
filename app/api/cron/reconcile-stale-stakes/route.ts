import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/server/admin-auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { reconcileOrphanedGoldDebits } from "@/lib/server/profile-store";
import { sweepDuelEscrow } from "@/lib/server/pvp-match-service";
import { settlePendingStackAcresPayouts } from "@/lib/server/stackacres-payout-store";
import { settlePendingStackAcresSales } from "@/lib/server/stackacres-sale-store";
import { returnStrandedStackAcresGoods } from "@/lib/server/stackacres-tables/at-once";

export const runtime = "nodejs";

/**
 * Refunds ledgered debits that never got a settlement: the process died between taking a stake and creating what
 * it paid for.
 */
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "cron:reconcile-stale-stakes", 10, 60 * 1000);
  if (limited) return limited;

  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }
  // Duels first: this confirms debits whose match was written but never linked, which keeps the pass below from
  // refunding an ante in a live pot.
  const duels = await sweepDuelEscrow().catch((error: unknown) => {
    console.error("cron.reconcile.duel_sweep_failed", { error });
    return null;
  });
  // Without the duel sweep the orphan pass could refund an ante in a live pot. Skip it: a refund is only ever
  // late, never wrong.
  const refunds = duels
    ? await reconcileOrphanedGoldDebits(15).catch((error: unknown) => {
        console.error("cron.reconcile.orphan_pass_failed", { error });
        return null;
      })
    : null;
  // Farm payments are owed by their own receipts, so they are paid whatever happened above, and each kind runs even
  // if the other fails: a sale that can't be paid must not hold up every till and contract.
  const [sales, payouts, materials] = await Promise.allSettled([
    settlePendingStackAcresSales(),
    settlePendingStackAcresPayouts(),
    returnStrandedStackAcresGoods(),
  ]);
  // Only ever late: opening the farm puts them back too.
  if (materials.status === "rejected") console.error("cron.reconcile.materials_waiting", { error: materials.reason });
  if (sales.status === "rejected" || payouts.status === "rejected") {
    console.error("cron.reconcile.payments_waiting", {
      sales: sales.status === "rejected" ? sales.reason : undefined,
      payouts: payouts.status === "rejected" ? payouts.reason : undefined,
    });
  }
  if (!duels) return NextResponse.json({ error: "Duel sweep failed; orphan pass skipped." }, { status: 500 });
  if (!refunds) return NextResponse.json({ error: "Could not run the stake reconciliation sweep." }, { status: 500 });
  if (sales.status === "rejected" || payouts.status === "rejected") {
    return NextResponse.json({ error: "Some farm payments are still waiting." }, { status: 500 });
  }
  return NextResponse.json({ ...refunds, duels, sales: sales.value, payouts: payouts.value, materials: materials.status === "fulfilled" ? materials.value : null });
}
