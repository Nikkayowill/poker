import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/account/stackacres-beta/route";
import { ensureProfile, linkProfileToUser, setStackAcresAccess, stackAcresActionGate } from "./profile-store";
import { tokenHasStackAcresAccess } from "./stackacres-access";

describe("private beta", () => {
  it("guests cannot request access, play, or receive an invitation", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    expect(await setStackAcresAccess(profile.id, true)).toBe(false);
    expect((await stackAcresActionGate(token)).access).toBe(false);
    expect(await tokenHasStackAcresAccess(token)).toBe(false);
    expect(profile.stackacresAccess).toBe(false);
    expect((await POST(new NextRequest("https://stackchips.test/api/account/stackacres-beta", {
      method: "POST", headers: { cookie: `river_session=${token}`, "x-request-beta": "1" },
    }))).status).toBe(403);
  });

  it("binds the request to the session and ignores client-provided decisions and identities", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await linkProfileToUser(token, randomUUID());
    const request = () => new NextRequest("https://stackchips.test/api/account/stackacres-beta", {
      method: "POST", headers: { cookie: `river_session=${token}`, "x-request-beta": "1" },
      body: JSON.stringify({ playerId: randomUUID(), status: "approved" }),
    });
    expect(await (await GET(request())).json()).toEqual({ playerId: profile.id, status: "eligible" });
    for (let i = 0; i < 2; i++) {
      expect(await (await POST(request())).json()).toEqual({ playerId: profile.id, status: "pending" });
    }
    expect(await tokenHasStackAcresAccess(token)).toBe(false);
    expect(await setStackAcresAccess(profile.id, true, "pending")).toBe(true);
    expect(await setStackAcresAccess(profile.id, false, "pending")).toBe(false);
    expect(await tokenHasStackAcresAccess(token)).toBe(true);
    expect(await setStackAcresAccess(profile.id, false, "approved")).toBe(true);
    expect(await (await POST(request())).json()).toEqual({ playerId: profile.id, status: "declined" });
    expect(await tokenHasStackAcresAccess(token)).toBe(false);
  });
});
