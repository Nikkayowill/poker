import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { banProfile, ensureProfile, setStackAcresAccess } from "@/lib/server/profile-store";
import { setStackAcresFree } from "@/lib/server/stackacres-launch";
import { POST } from "./route";

const send = (token: string, body: unknown) =>
  POST(new NextRequest("https://stackchips.test/api/stackacres/actions", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `river_session=${token}` },
    body: JSON.stringify(body),
  }));

async function farmer() {
  const token = randomUUID();
  const { id, goldBalance } = await ensureProfile(token);
  await setStackAcresAccess(id, true);
  return { token, id, goldBalance };
}

const buyHen = (key: string) => ({ action: "stock", stock: "hen", key });

describe("POST /api/stackacres/actions", () => {
  afterEach(() => setStackAcresFree(true));

  it("runs an action once however many times the same key is sent", async () => {
    const { token } = await farmer();
    const claim = { action: "claim-starter-seeds", key: randomUUID() };
    const first = await send(token, claim);
    const again = await send(token, claim);
    expect([first.status, again.status]).toEqual([200, 200]);
    expect((await again.json()).seedStock).toEqual((await first.json()).seedStock);
  });

  it("refuses a suspended player and takes no Gold", async () => {
    const { token, id, goldBalance } = await farmer();
    await banProfile(id, true);
    expect((await send(token, buyHen(randomUUID()))).status).toBe(403);
    expect((await ensureProfile(token)).goldBalance).toBe(goldBalance);
  });

  it("is shut to a player without access once the farm is not free", async () => {
    const token = randomUUID();
    await ensureProfile(token);
    await setStackAcresFree(false);
    expect((await send(token, { action: "claim-starter-seeds" })).status).toBe(401);
  });

  it("refuses a sale with no key, which could be paid twice", async () => {
    const { token } = await farmer();
    const response = await send(token, { action: "sell", item: "eggs", quantity: 1, buyer: "general-store" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Try that sale again." });
  });

  it.each([{}, { action: "give-me-gold" }, { action: "sell", item: "eggs", quantity: -5, buyer: "general-store", key: "k" }])(
    "refuses %j",
    async (body) => {
      const { token } = await farmer();
      expect((await send(token, body)).status).toBe(400);
    },
  );
});
