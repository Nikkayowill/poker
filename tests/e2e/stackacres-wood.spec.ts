import { expect, test, type APIRequestContext, type BrowserContext } from "./fixtures";
import { grantAccess, unlockAdmin } from "./farm";

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };

  await grantAccess(admin, profile.id);
  return profile.id;
}

test("chopping a tree fills the barn with Wood and felling it takes a few swings", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext();
  try {
    await unlockAdmin(adminContext.request);
    await admitFarmer(farmerContext, adminContext.request);
    const api = farmerContext.request;

    const opened = await api.get("/api/stackacres");
    expect(opened.ok()).toBe(true);
    const view = (await opened.json()) as {
      woodNodes: { nodeId: string; ready: boolean; hitsRemaining: number }[];
      inventory?: Record<string, number>;
    };
    const before = view.woodNodes.find((node) => node.nodeId === "homestead-1");
    expect(before).toMatchObject({ ready: true, hitsRemaining: 3 });

    const badNode = await api.post("/api/stackacres/actions", {
      data: { action: "chop-tree", nodeId: "not-a-real-tree" },
    });
    expect(badNode.status()).toBe(400);

    let wood = 0;
    for (let swing = 1; swing <= 3; swing++) {
      const response = await api.post("/api/stackacres/actions", {
        data: { action: "chop-tree", nodeId: "homestead-1" },
      });
      expect(response.ok()).toBe(true);
      const data = (await response.json()) as {
        woodChopped: { nodeId: string; quantity: number; felled: boolean } | null;
        woodNodes: { nodeId: string; ready: boolean; hitsRemaining: number }[];
        inventory: Record<string, number>;
      };
      expect(data.woodChopped).not.toBeNull();
      wood += data.woodChopped!.quantity;
      expect(data.inventory.wood).toBe(wood);

      const node = data.woodNodes.find((entry) => entry.nodeId === "homestead-1")!;
      if (swing < 3) {
        expect(data.woodChopped!.felled).toBe(false);
        expect(node.ready).toBe(true);
        expect(node.hitsRemaining).toBe(3 - swing);
      } else {
        expect(data.woodChopped!.felled).toBe(true);
        expect(node.ready).toBe(false);
      }
    }

    const afterFelled = await api.post("/api/stackacres/actions", {
      data: { action: "chop-tree", nodeId: "homestead-1" },
    });
    expect(afterFelled.ok()).toBe(true);
    const stillFelled = (await afterFelled.json()) as {
      woodChopped: unknown | null;
      inventory: Record<string, number>;
    };
    expect(stillFelled.woodChopped).toBeNull();
    expect(stillFelled.inventory.wood).toBe(wood);

    const otherTree = await api.post("/api/stackacres/actions", {
      data: { action: "chop-tree", nodeId: "homestead-2" },
    });
    expect(otherTree.ok()).toBe(true);
    const otherData = (await otherTree.json()) as {
      woodChopped: { felled: boolean; quantity: number } | null;
    };
    expect(otherData.woodChopped).not.toBeNull();
    expect(otherData.woodChopped!.felled).toBe(false);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
