import { NextRequest, NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/server/public-error";
import { isCronAuthorized } from "@/lib/server/admin-auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { reconcileOrphanedGoldDebits } from "@/lib/server/profile-store";
import { sweepDuelEscrow } from "@/lib/server/pvp-match-service";
import { settlePendingStackAcresPayouts } from "@/lib/server/stackacres-payout-store";
import { settlePendingStackAcresSales } from "@/lib/server/stackacres-sale-store";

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
  try {
    // Duels first: this confirms debits whose match was written but never linked, which keeps the pass below from
    // refunding an ante in a live pot.
    const duels = await sweepDuelEscrow().catch((error: unknown) => {
      console.error("cron.reconcile.duel_sweep_failed", { error });
      return null;
    });
    // Without the duel sweep the orphan pass could refund an ante in a live pot. Skip it: a refund is only ever
    // late, never wrong.
    if (!duels) return NextResponse.json({ error: "Duel sweep failed; orphan pass skipped." }, { status: 500 });
    const result = await reconcileOrphanedGoldDebits(15);
    // Each runs even if the other fails: a sale that can't be paid must not hold up every till and contract.
    const [sales, payouts] = await Promise.allSettled([settlePendingStackAcresSales(), settlePendingStackAcresPayouts()]);
    if (sales.status === "rejected" || payouts.status === "rejected") {
      console.error("cron.reconcile.payments_waiting", {
        sales: sales.status === "rejected" ? sales.reason : undefined,
        payouts: payouts.status === "rejected" ? payouts.reason : undefined,
      });
      return NextResponse.json({ error: "Some farm payments are still waiting." }, { status: 500 });
    }
    return NextResponse.json({ ...result, duels, sales: sales.value, payouts: payouts.value });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not run the stake reconciliation sweep.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
