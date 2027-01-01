import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { DAILY_GOLD_GRANT, ensureProfile, linkProfileToUser } from "@/lib/server/profile-store";
import { POST } from "./route";

const claim = (token: string) =>
  POST(new NextRequest("https://stackchips.test/api/profile/gold/claim", { method: "POST", headers: { cookie: `river_session=${token}` } }));

describe("POST /api/profile/gold/claim", () => {
  it("pays a signed-up player once a day, even when asked twice at once", async () => {
    const token = randomUUID();
    await ensureProfile(token);
    // After signing up, which pays a bonus of its own.
    const before = (await linkProfileToUser(token, randomUUID())).goldBalance;

    const statuses = (await Promise.all([claim(token), claim(token)])).map((response) => response.status);

    expect(statuses.sort()).toEqual([200, 400]);
    expect((await ensureProfile(token)).goldBalance).toBe(before + DAILY_GOLD_GRANT);
  });

  it("pays a guest nothing, since a guest can start over and ask again", async () => {
    const token = randomUUID();
    const before = (await ensureProfile(token)).goldBalance;
    expect((await claim(token)).status).toBe(403);
    expect((await ensureProfile(token)).goldBalance).toBe(before);
  });
});
