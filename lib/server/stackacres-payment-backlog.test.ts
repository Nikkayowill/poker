import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  rows: [] as Array<{ id: string; profile_id: string; net: number; kind: string; paid_at: string | null }>,
  credit: vi.fn(),
  reads: 0,
}));
vi.mock("./profile-store", () => ({ creditGoldByProfileLedgered: (...args: unknown[]) => fixture.credit(...args) }));
vi.mock("./supabase-admin", () => ({
  adminClient: () => ({
    from: (table: string) => {
      let id: string | undefined;
      let from = 0;
      let limit = 500;
      let patch: { paid_at: string } | undefined;
      const query = {
        select: () => query, is: () => query, order: () => query,
        range: (start: number, end: number) => { from = start; limit = end - start + 1; return query; },
        eq: (key: string, value: string) => { if (key === "id") id = value; return query; },
        update: (value: { paid_at: string }) => { patch = value; return query; },
        maybeSingle: async () => ({ data: { owner_profile_id: "wallet" }, error: null }),
        then: (resolve: (value: unknown) => unknown) => {
          if (patch) {
            fixture.rows.find((row) => row.id === id)!.paid_at = patch.paid_at;
            return Promise.resolve(resolve({ data: null, error: null }));
          }
          if (table !== "stackacres_save_slots") fixture.reads++;
          return Promise.resolve(resolve({ data: fixture.rows.filter((row) => !row.paid_at).slice(from, from + limit), error: null }));
        },
      };
      return query;
    },
  }),
}));

import { settlePendingStackAcresSales } from "./stackacres-sale-store";
import { settlePendingStackAcresPayouts } from "./stackacres-payout-store";

beforeEach(() => {
  fixture.rows = Array.from({ length: 501 }, (_, id) => ({
    id: String(id), profile_id: "farm", net: 2, kind: "test", paid_at: null,
  }));
  fixture.credit.mockReset().mockResolvedValue({ success: true });
  fixture.reads = 0;
});

describe.each([
  ["sales", settlePendingStackAcresSales],
  ["payouts", settlePendingStackAcresPayouts],
] as const)("%s recovery backlogs", (_, settle) => {
  it("drains the second page before reporting success", async () => {
    expect(await settle("farm")).toEqual({ found: 501, paid: 501 });
    expect(fixture.reads).toBe(2);
    expect(fixture.rows.every((row) => row.paid_at)).toBe(true);
    expect(new Set(fixture.credit.mock.calls.map((call) => call[2])).size).toBe(501);
    expect(await settle("farm")).toEqual({ found: 0, paid: 0 });
    expect(fixture.credit).toHaveBeenCalledTimes(501);
  });

  it("preserves a failed second page and pays it once after recovery", async () => {
    fixture.credit.mockImplementation(async (_wallet, _amount, key: string) => {
      if (key.endsWith(":500")) throw new Error("wallet unavailable");
      return { success: true };
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(settle("farm")).rejects.toThrow("waiting");
      expect(fixture.rows.filter((row) => row.paid_at === null).map((row) => row.id)).toEqual(["500"]);
      fixture.credit.mockResolvedValue({ success: true });
      expect(await settle("farm")).toEqual({ found: 1, paid: 1 });
    } finally { log.mockRestore(); }
  });

  it("closes zero-net receipts without issuing a wallet credit", async () => {
    fixture.rows[500].net = 0;
    expect(await settle("farm")).toEqual({ found: 501, paid: 501 });
    expect(fixture.credit).toHaveBeenCalledTimes(500);
    expect(fixture.rows[500].paid_at).toBeTruthy();
  });
});
