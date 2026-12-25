import { describe, expect, it, vi } from "vitest";
import { ensureProfile, setStackAcresAccess } from "./profile-store";
import { MAX_GAP_SECONDS, recordStackAcresPlaytime } from "./stackacres-playtime";

// These cover the locked gate, which is what runs once STACKACRES_FREE is switched off.
vi.mock("@/lib/stackacres/free-access", () => ({ STACKACRES_FREE: false }));

const T0 = Date.UTC(2026, 11, 12, 12, 0, 0);

async function farmer(token: string) {
  const profile = await ensureProfile(token);
  await setStackAcresAccess(profile.id, true);
}

describe("recordStackAcresPlaytime", () => {
  it("counts the gap between pings and nothing for the first one", async () => {
    await farmer("playtime-steady");
    expect(await recordStackAcresPlaytime("playtime-steady", T0)).toBe(0);
    expect(await recordStackAcresPlaytime("playtime-steady", T0 + 60_000)).toBe(60);
    expect(await recordStackAcresPlaytime("playtime-steady", T0 + 120_000)).toBe(120);
  });

  it("starts a new stretch after the farm was closed instead of counting the gap", async () => {
    await farmer("playtime-closed");
    await recordStackAcresPlaytime("playtime-closed", T0);
    await recordStackAcresPlaytime("playtime-closed", T0 + 60_000);
    const afterBreak = await recordStackAcresPlaytime("playtime-closed", T0 + 60_000 + (MAX_GAP_SECONDS + 1) * 1000);
    expect(afterBreak).toBe(60);
  });

  it("counts nothing for a profile without farm access", async () => {
    await ensureProfile("playtime-locked");
    expect(await recordStackAcresPlaytime("playtime-locked", T0)).toBeNull();
  });
});
