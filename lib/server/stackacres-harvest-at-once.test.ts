import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ client: null as null | { rpc: ReturnType<typeof vi.fn> } }));
vi.mock("./supabase-admin", () => ({ adminClient: () => db.client }));

import { harvestStackAcresUnitsAtOnce, type HarvestUnitPlan, type StoredStackAcresUnit } from "./stackacres-store";

const NOW = new Date("2026-12-30T12:00:00Z");
const unit = (id: string, stock: string) => ({ id, stock, version: 4 }) as unknown as StoredStackAcresUnit;
const plans: HarvestUnitPlan[] = [
  { unit: unit("a", "wheat"), muckFee: null, restart: null, credits: [{ item: "wheat", quantity: 3 }], enrichSlot: null },
  { unit: unit("b", "pig"), muckFee: 5, restart: null, credits: [], enrichSlot: null },
  {
    unit: unit("c", "wheat"),
    muckFee: null,
    restart: { readyAt: new Date("2027-01-02T12:00:00Z"), wateredAt: NOW, fedAt: "2026-12-30T11:55:00.000Z", crop: { growDays: 3, daysGrown: 0, settledDay: 9, wateredDay: null } },
    credits: [{ item: "wheat", quantity: 2 }],
    enrichSlot: 7,
  },
];

beforeEach(() => {
  db.client = { rpc: vi.fn() };
});

describe("harvestStackAcresUnitsAtOnce", () => {
  it("has nothing to call in memory, and does not ask for the plan", async () => {
    db.client = null;
    const plan = vi.fn(() => plans);
    expect(await harvestStackAcresUnitsAtOnce("farm", NOW, plan, "key")).toBeNull();
    expect(plan).not.toHaveBeenCalled();
  });

  it("names each unit's version and what becomes of it", async () => {
    db.client!.rpc.mockResolvedValue({ data: { settled: ["a", "c"], revision: 12 }, error: null });
    const done = await harvestStackAcresUnitsAtOnce("farm", NOW, () => plans, "key");
    expect(done).toEqual({ settled: new Set(["a", "c"]), revision: 12 });
    const [name, sent] = db.client!.rpc.mock.calls[0] as [string, { p_units: Record<string, unknown>[]; p_key: string; p_now: string }];
    expect(name).toBe("harvest_homestead_units");
    expect(sent).toMatchObject({ p_profile_id: "farm", p_key: "key", p_now: NOW.toISOString() });
    expect(sent.p_units.map(({ id, version, mode, livestock }) => [id, version, mode, livestock])).toEqual([
      ["a", 4, "remove", false],
      ["b", 4, "muck", true],
      ["c", 4, "restart", false],
    ]);
    expect(sent.p_units[2]).toMatchObject({
      ready_at: "2027-01-02T12:00:00.000Z",
      last_watered_at: NOW.toISOString(),
      fed_at: "2026-12-30T11:55:00.000Z",
      crop: { grow_days: 3, days_grown: 0, settled_day: 9, watered_day: null },
      enrich_slot: 7,
    });
  });

  it("answers null on a database that does not have the function yet, and throws on any other failure", async () => {
    db.client!.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "not found" } });
    expect(await harvestStackAcresUnitsAtOnce("farm", NOW, () => plans, "key")).toBeNull();
    db.client!.rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "timeout" } });
    await expect(harvestStackAcresUnitsAtOnce("farm", NOW, () => plans, "key")).rejects.toThrow("timeout");
  });
});
