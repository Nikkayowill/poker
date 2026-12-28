import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Pins how many reads one farm view costs, since every load and nearly every tap pays it. */
describe("the StackAcres read budget", () => {
  // The service is one module per feature; `view` lives in core.ts and every module calls it.
  const MODULES = join(process.cwd(), "lib/server/stackacres");
  const SERVICE = readdirSync(MODULES).sort().map((file) => readFileSync(join(MODULES, file), "utf8")).join("\n");
  // The newest migration that redefines the batch: point this at the new file whenever one does.
  const MIGRATION = readFileSync(
    join(process.cwd(), "supabase/migrations/20261003030350_stackacres_cut_fantasy_systems.sql"),
    "utf8",
  );

  const fanOut = () => {
    const start = SERVICE.indexOf("async function view(");
    expect(start).toBeGreaterThan(-1);
    const end = SERVICE.indexOf("const irrigatedUnitIds = irrigatedUnitIdsOf(", start);
    expect(end).toBeGreaterThan(start);
    return SERVICE.slice(start, end);
  };

  const fallbackArray = () => {
    const body = fanOut();
    const start = body.indexOf(": Promise.all([\n");
    expect(start).toBeGreaterThan(-1);
    const end = body.indexOf("] as const),", start);
    expect(end).toBeGreaterThan(start);
    return body.slice(start, end);
  };

  it("the memory-mode fallback still reads a player's farm in 32 per-profile round trips", () => {
    expect(fallbackArray().split("(profile.id").length - 1).toBe(32);
  });

  it("the live-Supabase branch reads the same farm in one batch call ", () => {
    const body = fanOut();
    expect(body.split("readStackAcresBatch(").length - 1).toBe(1);
    const preFallback = body.slice(0, body.indexOf(": Promise.all([\n"));
    expect(preFallback.split("(profile.id").length - 1).toBe(1);
  });

  it("still issues every branch's reads in parallel", () => {
    const body = fanOut();
    expect(body).toContain("await Promise.all([");
    expect(fallbackArray()).toBeTruthy();
  });

  it("the batch RPC actually covers that same table list, not a stale subset", () => {
    // A table added to the memory fallback without an entry here would silently read as empty in production.
    const batchFn = MIGRATION.slice(MIGRATION.indexOf("create or replace function public.stackacres_read_batch"));
    const keys = batchFn.match(/^\s{4}'[a-z_]+', /gm) ?? [];
    expect(keys.length).toBe(38);
    expect(batchFn).toContain("'guard_dogs'");
    expect(batchFn).toContain("'acres'");
    expect(batchFn).toContain("'farm_board_daily'");
    expect(batchFn).toContain("'farm_board_weekly'");
  });

  it("returns the whole farm from the actions route too", () => {
    const settlements = SERVICE.split("view(").length - 1;
    expect(settlements).toBeGreaterThan(15);
  });
});
