import { beforeEach, describe, expect, it, vi } from "vitest";

const credit = vi.fn();
vi.mock("./profile-store", () => ({ creditGoldByProfileLedgered: (...args: unknown[]) => credit(...args) }));
vi.mock("./supabase-admin", () => ({ adminClient: () => null }));

import { payStackAcresSale, recordStackAcresSale, settlePendingStackAcresSales, type SaleRequest } from "./stackacres-sale-store";
import { adjustStackAcresInventory } from "./stackacres-store";

let n = 0;
async function farmWith(eggs: number): Promise<SaleRequest> {
  const farmProfileId = `sale-farm-${++n}`;
  await adjustStackAcresInventory(farmProfileId, "eggs", eggs);
  return { farmProfileId, key: "one-sale", buyer: "general-store", item: "eggs", quantity: 2, price: 10, day: "2026-12-24", fee: 5 };
}
const held = (farm: string) => adjustStackAcresInventory(farm, "eggs", 0);
const receiptOf = async (sale: SaleRequest) => {
  const record = await recordStackAcresSale(sale);
  if (!("receipt" in record)) throw new Error(record.kind);
  return record;
};

beforeEach(() => {
  credit.mockReset();
  credit.mockResolvedValue({ success: true });
});

describe("a recorded sale", () => {
  it("moves the goods and takes upkeep once when the same key arrives twice together", async () => {
    const sale = await farmWith(4);
    const [first, second] = await Promise.all([receiptOf(sale), receiptOf(sale)]);
    expect([first.kind, second.kind].sort()).toEqual(["replay", "sold"]);
    expect(second.receipt.id).toBe(first.receipt.id);
    expect(first.receipt).toMatchObject({ gross: 20, net: 15 });
    expect(await held(sale.farmProfileId)).toBe(2);
  });

  it("refuses the same key for a different sale and changes nothing", async () => {
    const sale = await farmWith(4);
    await receiptOf(sale);
    await expect(recordStackAcresSale({ ...sale, quantity: 1 })).resolves.toEqual({ kind: "conflict" });
    expect(await held(sale.farmProfileId)).toBe(2);
  });

  it("stays owed when the payment fails, and is paid once under the same id later", async () => {
    const sale = await farmWith(2);
    const { receipt } = await receiptOf(sale);
    credit.mockRejectedValueOnce(new Error("ledger down"));
    await expect(payStackAcresSale(receipt, sale.farmProfileId)).rejects.toThrow("ledger down");
    await expect(settlePendingStackAcresSales(sale.farmProfileId)).resolves.toEqual({ found: 1, paid: 1 });
    await expect(settlePendingStackAcresSales(sale.farmProfileId)).resolves.toEqual({ found: 0, paid: 0 });
    expect(credit.mock.calls.map((call) => call[2])).toEqual([`stackacres-sell:${receipt.id}`, `stackacres-sell:${receipt.id}`]);
  });

  it("writes no receipt when there is not enough on hand", async () => {
    const sale = await farmWith(1);
    await expect(recordStackAcresSale(sale)).resolves.toEqual({ kind: "short" });
    await expect(settlePendingStackAcresSales(sale.farmProfileId)).resolves.toEqual({ found: 0, paid: 0 });
  });
});
