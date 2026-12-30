import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Sales and other payouts are owed separately, so one kind failing must not leave the other unpaid. */
const sales = vi.hoisted(() => vi.fn());
const payouts = vi.hoisted(() => vi.fn());
vi.mock("./stackacres-sale-store", () => ({ settlePendingStackAcresSales: sales }));
vi.mock("./stackacres-payout-store", () => ({ settlePendingStackAcresPayouts: payouts }));
const duels = vi.hoisted(() => vi.fn());
const refunds = vi.hoisted(() => vi.fn());
vi.mock("./profile-store", () => ({
  reconcileOrphanedGoldDebits: refunds,
  selectFarmSave: async () => "farm",
  ensurePlayerAndFarmSave: async () => ({ farmProfileId: "farm" }),
}));
vi.mock("./pvp-match-service", () => ({ sweepDuelEscrow: duels }));
vi.mock("./rate-limit", () => ({ enforceRateLimit: async () => null }));
vi.mock("./admin-auth", () => ({ isCronAuthorized: () => true }));
vi.mock("@/app/api/stackacres/write-gate", () => ({ farmWriteGate: async () => ({ token: "token" }) }));

import { GET as nightly } from "@/app/api/cron/reconcile-stale-stakes/route";
import { POST as select } from "@/app/api/stackacres/save-slots/select/route";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  sales.mockReset().mockRejectedValue(new Error("Some sales are still waiting to be paid."));
  payouts.mockReset().mockResolvedValue({ found: 1, paid: 1 });
  duels.mockReset().mockResolvedValue({});
  refunds.mockReset().mockResolvedValue({ found: 0, refunded: 0 });
});

describe("the nightly job's other work failing", () => {
  const run = () => nightly(new NextRequest("http://localhost/api/cron/reconcile-stale-stakes"));

  it("still pays farm sales and payouts when the duel sweep fails, and skips the refund pass", async () => {
    sales.mockResolvedValue({ found: 1, paid: 1 });
    duels.mockRejectedValue(new Error("duels down"));
    expect((await run()).status).toBe(500);
    expect(refunds).not.toHaveBeenCalled();
    expect(sales).toHaveBeenCalledTimes(1);
    expect(payouts).toHaveBeenCalledTimes(1);
  });

  it("still pays farm sales and payouts when the refund pass fails", async () => {
    sales.mockResolvedValue({ found: 1, paid: 1 });
    refunds.mockRejectedValue(new Error("scan failed"));
    expect((await run()).status).toBe(500);
    expect(sales).toHaveBeenCalledTimes(1);
    expect(payouts).toHaveBeenCalledTimes(1);
  });

  it("answers with the counts when everything ran", async () => {
    sales.mockResolvedValue({ found: 2, paid: 2 });
    const response = await run();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ found: 0, refunded: 0, sales: { paid: 2 }, payouts: { paid: 1 } });
  });
});

describe("a sale that cannot be paid", () => {
  it("does not stop the nightly job paying the other payouts, and the job still reports failure", async () => {
    const response = await nightly(new NextRequest("http://localhost/api/cron/reconcile-stale-stakes"));
    expect(payouts).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(500);
  });

  it("does not stop opening a farm paying its other payouts", async () => {
    const response = await select(new NextRequest("http://localhost/api/stackacres/save-slots/select", {
      method: "POST",
      body: JSON.stringify({ slot: 1, generation: "6f7d2a8e-6a55-4b4e-9d2b-0d3f2a1c9b11" }),
    }));
    expect(response.status).toBe(200);
    expect(payouts).toHaveBeenCalledWith("farm");
  });
});
