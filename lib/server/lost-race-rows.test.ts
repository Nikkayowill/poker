import { describe, expect, it, vi } from "vitest";

/** What PostgREST sends when a function returning one table row matched nothing. */
const nullRow = { data: { id: null }, error: null };

vi.mock("./supabase-admin", () => ({
  adminClient: () => ({ rpc: () => ({ single: async () => nullRow, maybeSingle: async () => nullRow }) }),
}));

import { cancelStaleHeadsUpTable, settleHeadsUpTable } from "./heads-up-store";
import { cancelStaleSitAndGoTable, setSitAndGoGameId } from "./sit-and-go-store";

describe("a table write that lost its race", () => {
  const table = { id: "table", version: 3 } as Parameters<typeof settleHeadsUpTable>[0];

  it.each([
    ["settling a heads-up table", () => settleHeadsUpTable(table, "winner")],
    ["cancelling a stale heads-up table", () => cancelStaleHeadsUpTable(table)],
    ["linking a Sit & Go game", () => setSitAndGoGameId("table", "game")],
    ["cancelling a stale Sit & Go table", () => cancelStaleSitAndGoTable("table", 3)],
  ])("reads as null when %s", async (_what, write) => {
    expect(await write()).toBeNull();
  });
});
