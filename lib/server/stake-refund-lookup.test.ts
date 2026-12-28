import { randomUUID } from "crypto";
import { describe, expect, it, vi } from "vitest";
import { findStakeToRefund } from "./profile-store";

const db = vi.hoisted(() => ({ rows: [] as { correlation_id: string; kind: string }[] }));
vi.mock("./supabase-admin", () => {
  const query = {
    select: () => query,
    eq: () => query,
    like: () => query,
    order: async () => ({ data: db.rows, error: null }),
  };
  return { adminClient: () => ({ from: () => query }) };
});

function ledger(...entries: [id: string, ...kinds: string[]][]) {
  db.rows = entries.flatMap(([id, ...kinds]) => kinds.map((kind) => ({ correlation_id: id, kind })));
}

const lookup = () => findStakeToRefund(randomUUID(), "stake:");

describe("findStakeToRefund", () => {
  it("skips a stake that was already paid back", async () => {
    ledger(["stake:1", "debit", "confirmed", "credit"], ["stake:2", "debit", "confirmed"]);
    expect(await lookup()).toBe("stake:2");
  });

  it("takes the confirmed stake, because the sweep will still return the other one", async () => {
    ledger(["stake:1", "debit"], ["stake:2", "debit", "confirmed"]);
    expect(await lookup()).toBe("stake:2");
  });

  it("names a repaid stake when nothing is owed, so refunding it pays nothing", async () => {
    ledger(["stake:1", "debit", "credit"]);
    expect(await lookup()).toBe("stake:1");
  });

  it("is null when the player has no such stake", async () => {
    ledger();
    expect(await lookup()).toBeNull();
  });
});
