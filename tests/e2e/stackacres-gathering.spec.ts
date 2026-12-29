import { expect, test, type Page } from "./fixtures";
import { admitGuest, enterFarm, grantAccess, openSave, standAt, tapSettledWorld as tapWorld, unlockAdmin } from "./farm";

interface Handle {
  scene: {
    farmerPoint: () => { x: number; y: number };
    isWalking: () => boolean;
    isSwinging: () => boolean;
    isBlockedAt: (at: { x: number; y: number }) => boolean;
    nodeDrawn: (tag: string) => "standing" | "spent" | null;
  };
}

const TREE_3 = { x: 744, y: 502 };
const TREE_3_OUTER = { x: 762, y: 500 };
const TREE_4_FOOT = { x: 144, y: 736 };
const BUSH = { x: 344, y: 206 };
const FORAGE_BUSH = { x: 312, y: 206 };
const HOUSE_WALL = { x: 264, y: 280 };

test.use({ viewport: { width: 932, height: 430 } });

type SceneMethod = keyof Handle["scene"];
type SceneResult<M extends SceneMethod> = ReturnType<Handle["scene"][M]>;

function sceneCall<M extends SceneMethod>(page: Page, method: M, ...args: Parameters<Handle["scene"][M]>): Promise<SceneResult<M>> {
  return page.evaluate(
    ([name, list]) => {
      const target = (window as unknown as { __stackacres: { scene: Record<string, (...a: unknown[]) => unknown> } }).__stackacres.scene;
      return target[name as string](...(list as unknown[]));
    },
    [method, args] as const,
  ) as Promise<SceneResult<M>>;
}

async function hitsLeft(page: Page, list: "woodNodes" | "stoneNodes", nodeId: string): Promise<number> {
  const view = (await (await page.request.get("/api/stackacres")).json()) as Record<string, { nodeId: string; hitsRemaining: number; ready: boolean }[] | undefined>;
  const node = view[list]?.find((candidate) => candidate.nodeId === nodeId);
  if (!node) return -1;
  return node.ready ? node.hitsRemaining : 0;
}

test("felling a tree in the game leaves nothing behind, and only that tree goes", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("standing");

  expect(await sceneCall(page, "isBlockedAt", TREE_3)).toBe(true);
  expect(await sceneCall(page, "isBlockedAt", TREE_3_OUTER)).toBe(false);
  await standAt(page, "homestead", { x: TREE_3.x, y: TREE_3.y + 40 });
  await tapWorld(page, TREE_3);

  await expect.poll(() => hitsLeft(page, "woodNodes", "homestead-3"), { timeout: 10_000 }).toBe(2);
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("standing");
  for (const left of [1, 0]) {
    await expect.poll(() => sceneCall(page, "isSwinging")).toBe(false);
    await tapWorld(page, TREE_3);
    await expect.poll(() => hitsLeft(page, "woodNodes", "homestead-3"), { timeout: 10_000 }).toBe(left);
  }

  await expect.poll(() => sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("spent");
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-4")).toBe("standing");
  expect(await sceneCall(page, "isBlockedAt", TREE_3)).toBe(false);
});

const YARD_TREE = { x: 880, y: 160, id: "homestead-tree-880-160" };

test("any tree in the yard can be felled, and nothing blocks its spot", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const tag = `tree:${YARD_TREE.id}`;
  expect(await sceneCall(page, "nodeDrawn", tag)).toBe("standing");
  expect(await hitsLeft(page, "woodNodes", YARD_TREE.id)).toBe(3);

  await standAt(page, "homestead", { x: YARD_TREE.x, y: YARD_TREE.y + 20 });
  for (const left of [2, 1, 0]) {
    await expect.poll(() => sceneCall(page, "isSwinging")).toBe(false);
    await tapWorld(page, YARD_TREE);
    await expect.poll(() => hitsLeft(page, "woodNodes", YARD_TREE.id), { timeout: 10_000 }).toBe(left);
  }
  await expect.poll(() => sceneCall(page, "nodeDrawn", tag)).toBe("spent");

  let blockedTiles = 0;
  for (const dx of [-1, 0, 1]) {
    if (await sceneCall(page, "isBlockedAt", { x: YARD_TREE.x + dx * 16, y: YARD_TREE.y })) blockedTiles++;
  }
  expect(blockedTiles).toBe(0);
});

test("a tree felled earlier is already gone when the farm opens", async ({ context, page }) => {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  for (let swing = 0; swing < 3; swing++) {
    const response = await context.request.post("/api/stackacres/actions", {
      data: { action: "chop-tree", nodeId: "homestead-4" },
    });
    expect(response.ok()).toBe(true);
  }
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await enterFarm(page);

  await expect.poll(() => sceneCall(page, "nodeDrawn", "tree:homestead-4")).toBe("spent");
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("standing");
  expect(await sceneCall(page, "isBlockedAt", TREE_4_FOOT)).toBe(false);
});

test("a bush is walked through, and a house wall still stops you", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  expect(await sceneCall(page, "isBlockedAt", BUSH)).toBe(false);
  expect(await sceneCall(page, "isBlockedAt", HOUSE_WALL)).toBe(true);

  await standAt(page, "homestead", { x: BUSH.x - 40, y: BUSH.y + 10 });
  const beyond = { x: BUSH.x + 40, y: BUSH.y + 10 };
  await tapWorld(page, beyond);
  await page.waitForTimeout(300);
  await expect.poll(() => sceneCall(page, "isWalking"), { timeout: 10_000 }).toBe(false);

  const arrived = await sceneCall(page, "farmerPoint");
  expect(Math.abs(arrived.x - beyond.x)).toBeLessThan(16);
  expect(Math.abs(arrived.y - beyond.y)).toBeLessThan(16);
});

test("a farmer who is not tired leaves the berry bush alone", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  expect(await sceneCall(page, "nodeDrawn", "forage:homestead-1")).toBe("standing");

  await standAt(page, "homestead", { x: FORAGE_BUSH.x - 40, y: FORAGE_BUSH.y + 10 });
  await tapWorld(page, { x: FORAGE_BUSH.x, y: FORAGE_BUSH.y - 4 });
  await page.waitForTimeout(1000);

  expect(await sceneCall(page, "nodeDrawn", "forage:homestead-1")).toBe("standing");
  const view = (await (await context.request.get("/api/stackacres")).json()) as {
    forageNodes?: { nodeId: string; ready: boolean }[];
  };
  expect(view.forageNodes?.find((node) => node.nodeId === "homestead-1")?.ready).toBe(true);
  expect(await sceneCall(page, "isBlockedAt", FORAGE_BUSH)).toBe(false);
});
