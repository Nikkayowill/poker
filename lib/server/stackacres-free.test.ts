import { describe, expect, it } from "vitest";
import { STACKACRES_FREE } from "@/lib/stackacres/free-access";
import { ensureProfile, stackAcresActionGate } from "./profile-store";
import { tokenHasStackAcresAccess } from "./stackacres-access";
import { recordStackAcresPlaytime } from "./stackacres-playtime";

describe.runIf(STACKACRES_FREE)("StackAcres while it is free", () => {
  it("lets a new guest in without a grant and counts their playtime", async () => {
    const profile = await ensureProfile("free-guest");
    expect(profile.stackacresAccess).toBe(true);
    expect(await tokenHasStackAcresAccess("free-guest")).toBe(true);
    expect((await stackAcresActionGate("free-guest")).access).toBe(true);
    expect(await recordStackAcresPlaytime("free-guest", Date.UTC(2026, 11, 24))).toBe(0);
  });

  it("still needs a session", async () => {
    expect(await tokenHasStackAcresAccess(null)).toBe(false);
  });
});
