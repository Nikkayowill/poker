import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/account/stackacres-beta/route";
import { GET as spots } from "@/app/api/stackacres-beta-spots/route";
import { ensureProfile, linkProfileToUser, setStackAcresAccess, stackAcresActionGate, stackAcresBetaAccess } from "./profile-store";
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

  it("shows only the approved count, caps admissions and returns a revoked spot", async () => {
    const count = async () => (await spots(new NextRequest("https://stackchips.test/api/stackacres-beta-spots"))).json();
    const waiting = await Promise.all(Array.from({ length: 16 }, async () => {
      const token = randomUUID();
      const player = await ensureProfile(token);
      await linkProfileToUser(token, randomUUID());
      await stackAcresBetaAccess(token, true);
      return player.id;
    }));
    expect(await count()).toEqual({ filled: 0 });
    const first = waiting[0];
    expect(await setStackAcresAccess(first, true, "pending")).toBe(true);
    expect(await count()).toEqual({ filled: 1 });
    for (const id of waiting.slice(1, 15)) expect(await setStackAcresAccess(id, true, "pending")).toBe(true);
    expect(await setStackAcresAccess(waiting[15], true, "pending")).toBe(false);
    expect(await count()).toEqual({ filled: 15 });
    await setStackAcresAccess(first, false, "approved");
    expect(await count()).toEqual({ filled: 14 });
    expect(await setStackAcresAccess(waiting[15], true, "pending")).toBe(true);
  });
});
