import { expect, test } from "./fixtures";
import { admitWithGold, unlockAdmin } from "./farm";

test("mining a Stone node credits inventory, breaks after its swing count, and refuses until it regrows", async ({
  browser,
}) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await unlockAdmin(adminContext.request);

    await admitWithGold(farmerContext, adminContext.request, 100_000);
    const api = farmerContext.request;

    const bogus = await api.post("/api/stackacres/actions", {
      data: { action: "mine-stone", nodeId: "stone:mine-99" },
    });
    expect(bogus.status()).toBe(400);

    const first = await api.post("/api/stackacres/actions", {
      data: { action: "mine-stone", nodeId: "stone:mine-1" },
    });
    expect(first.ok()).toBe(true);
    const firstBody = (await first.json()) as {
      inventory?: Record<string, number>;
      stoneMined?: { landed: boolean; broke: boolean; amount: number };
    };
    expect(firstBody.stoneMined).toMatchObject({ landed: true, amount: 2 });
    expect(firstBody.inventory?.stone).toBe(2);

    let broke = firstBody.stoneMined?.broke ?? false;
    let stoneTotal = firstBody.inventory?.stone ?? 0;
    let guard = 0;
    while (!broke) {
      guard += 1;
      expect(guard).toBeLessThan(20);
      const swing = await api.post("/api/stackacres/actions", {
        data: { action: "mine-stone", nodeId: "stone:mine-1" },
      });
      expect(swing.ok()).toBe(true);
      const body = (await swing.json()) as {
        inventory?: Record<string, number>;
        stoneMined?: { landed: boolean; broke: boolean; amount: number };
      };
      expect(body.stoneMined?.landed).toBe(true);
      broke = body.stoneMined?.broke ?? false;
      stoneTotal = body.inventory?.stone ?? stoneTotal;
    }

    const refused = await api.post("/api/stackacres/actions", {
      data: { action: "mine-stone", nodeId: "stone:mine-1" },
    });
    expect(refused.ok()).toBe(true);
    const refusedBody = (await refused.json()) as {
      inventory?: Record<string, number>;
      stoneMined?: { landed: boolean; broke: boolean; amount: number };
    };
    expect(refusedBody.stoneMined).toEqual({ landed: false, broke: false, amount: 0 });
    expect(refusedBody.inventory?.stone).toBe(stoneTotal);

    const otherNode = await api.post("/api/stackacres/actions", {
      data: { action: "mine-stone", nodeId: "stone:mine-2" },
    });
    expect(otherNode.ok()).toBe(true);
    const otherBody = (await otherNode.json()) as { stoneMined?: { landed: boolean } };
    expect(otherBody.stoneMined?.landed).toBe(true);

    const before = (await (await api.get("/api/profile")).json()) as {
      profile: { goldBalance: number };
    };
    const sold = await api.post("/api/stackacres/actions", {
      data: { action: "sell", buyer: "general-store", item: "stone", quantity: 1, key: crypto.randomUUID() },
    });
    expect(sold.ok()).toBe(false);
    const after = (await (await api.get("/api/profile")).json()) as {
      profile: { goldBalance: number };
    };
    expect(after.profile.goldBalance).toBe(before.profile.goldBalance);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
