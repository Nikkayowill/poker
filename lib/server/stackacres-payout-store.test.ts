import { beforeEach, describe, expect, it, vi } from "vitest";

const credit = vi.fn();
vi.mock("./profile-store", () => ({ creditGoldByProfileLedgered: (...args: unknown[]) => credit(...args) }));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { payStackAcresPayout, recordStackAcresPayout, settlePendingStackAcresPayouts, type PayoutRequest } from "./stackacres-payout-store";
import { createLounge, readLounge } from "./stackacres-lounge-store";

const now = new Date("2026-12-25T12:00:00Z");
const till = { takings: 0, since: now.toISOString(), openedAt: now.toISOString() };

let n = 0;
async function loungeTill(): Promise<PayoutRequest> {
  const farmProfileId = `payout-farm-${++n}`;
  await createLounge(farmProfileId, { stock: {}, till: { ...till, takings: 90 }, collected: 0 });
  return {
    farmProfileId, kind: "stackacres_lounge_till", gross: 90, day: "2026-12-25", fee: 0, now,
    source: { type: "lounge", version: 0, next: { stock: {}, till, collected: 90 } },
  };
}

beforeEach(() => {
  credit.mockReset();
  credit.mockResolvedValue({ success: true });
});

describe("a recorded payout", () => {
  it("writes one receipt when two requests empty the same till", async () => {
    const payout = await loungeTill();
    const both = await Promise.all([recordStackAcresPayout(payout), recordStackAcresPayout(payout)]);
    expect(both.map((record) => record.kind).sort()).toEqual(["moved", "recorded"]);
    expect((await readLounge(payout.farmProfileId))?.collected).toBe(90);
  });

  it("stays owed when every payment attempt fails, and is paid once under the same id later", async () => {
    const payout = await loungeTill();
    const record = await recordStackAcresPayout(payout);
    if (record.kind !== "recorded") throw new Error(record.kind);
    credit.mockRejectedValue(new Error("ledger down"));
    await expect(payStackAcresPayout(record.receipt, payout.farmProfileId)).rejects.toThrow("ledger down");
    credit.mockResolvedValue({ success: true });
    await expect(settlePendingStackAcresPayouts(payout.farmProfileId)).resolves.toEqual({ found: 1, paid: 1 });
    await expect(settlePendingStackAcresPayouts(payout.farmProfileId)).resolves.toEqual({ found: 0, paid: 0 });
    expect(new Set(credit.mock.calls.map((call) => call[2]))).toEqual(new Set([`stackacres-payout:${record.receipt.id}`]));
  });
});
