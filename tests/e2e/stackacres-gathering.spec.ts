import { expect, test, type BrowserContext, type Page } from "./fixtures";

/** What a player sees when they gather: felled trees, mined boulders and walk-through bushes. The server rules are in the wood and mining specs. */

interface Handle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    farmerPoint: () => { x: number; y: number };
    isWalking: () => boolean;
    isSwinging: () => boolean;
    isBlockedAt: (at: { x: number; y: number }) => boolean;
    nodeDrawn: (tag: string) => "standing" | "spent" | null;
  };
}

/** Where things stand on the Homestead (public/stackacres-td/areas/homestead/area.json).
 *  The four choppable trees stand in the yard, between the buildings and the lake. */
const TREE_3 = { x: 566, y: 170 };
/** Trunk tiles that only one tree stands on: tree 3's outer tile, and the one under tree 4's foot. */
const TREE_3_OUTER = { x: 584, y: 168 };
const TREE_4_FOOT = { x: 728, y: 232 };
/** Bush 1 of the four berried ones, which are the forage nodes (lib/stackacres/forage.ts). */
const BUSH = { x: 250, y: 300 };
/** Bush 2, picked by the forage test below so the walk-through test above keeps its own. */
const FORAGE_BUSH = { x: 764, y: 300 };
const HOUSE_WALL = { x: 472, y: 248 };

test.use({ viewport: { width: 932, height: 430 } });

async function openStackAcres(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect(
    (await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok(),
  ).toBe(true);
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
      // Blocked storage: the welcome would show, and the test would say so.
    }
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres));
  await page.waitForTimeout(1500);
}

type SceneMethod = keyof Handle["scene"];
type SceneResult<M extends SceneMethod> = ReturnType<Handle["scene"][M]>;

/** Calls one of the dev-handle scene methods in the page. */
function sceneCall<M extends SceneMethod>(page: Page, method: M, ...args: Parameters<Handle["scene"][M]>): Promise<SceneResult<M>> {
  return page.evaluate(
    ([name, list]) => {
      const target = (window as unknown as { __stackacres: { scene: Record<string, (...a: unknown[]) => unknown> } }).__stackacres.scene;
      return target[name as string](...(list as unknown[]));
    },
    [method, args] as const,
  ) as Promise<SceneResult<M>>;
}

/** How many swings a tree or boulder still owes, off the server's own snapshot. */
async function hitsLeft(page: Page, list: "woodNodes" | "stoneNodes", nodeId: string): Promise<number> {
  const view = (await (await page.request.get("/api/stackacres")).json()) as Record<string, { nodeId: string; hitsRemaining: number; ready: boolean }[] | undefined>;
  const node = view[list]?.find((candidate) => candidate.nodeId === nodeId);
  if (!node) return -1;
  return node.ready ? node.hitsRemaining : 0;
}

test("felling a tree in the game leaves nothing behind, and only that tree goes", async ({ context, page }) => {
  await openStackAcres(context, page);
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("standing");

  expect(await sceneCall(page, "isBlockedAt", TREE_3_OUTER)).toBe(true);
  await sceneCall(page, "placeFarmer", "homestead", { x: TREE_3.x, y: TREE_3.y + 40 });
  await page.waitForTimeout(500);
  // The trunk BASE, not the canopy. Tree 3 stands at the top edge of the map,
  // where the camera cannot scroll any further up, so its crown sits behind
  // the HUD's own chips -- a click there lands on a button, not the canvas.
  const point = await sceneCall(page, "clientPointFor", TREE_3.x, TREE_3.y);
  await page.mouse.click(point.x, point.y);

  // No popup: each tap is one swing. The next tap waits for the server to count this one.
  await expect.poll(() => hitsLeft(page, "woodNodes", "homestead-3"), { timeout: 10_000 }).toBe(2);
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("standing");
  for (const left of [1, 0]) {
    // A tap during a swing is ignored, so the next one waits for the blade to land.
    await expect.poll(() => sceneCall(page, "isSwinging")).toBe(false);
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => hitsLeft(page, "woodNodes", "homestead-3"), { timeout: 10_000 }).toBe(left);
  }

  await expect.poll(() => sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("spent");
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-4")).toBe("standing");
  // A standing trunk is three tiles wide; once it is gone the whole spot can be walked over.
  expect(await sceneCall(page, "isBlockedAt", TREE_3_OUTER)).toBe(false);
  expect(await sceneCall(page, "isBlockedAt", TREE_3)).toBe(false);
});

/** One of the yard's natural trees, on open ground with no other tree near. Its id comes from where it stands. */
const YARD_TREE = { x: 312, y: 472, id: "homestead-tree-312-472" };

test("any tree in the yard can be felled, and nothing blocks its spot", async ({ context, page }) => {
  await openStackAcres(context, page);
  const tag = `tree:${YARD_TREE.id}`;
  expect(await sceneCall(page, "nodeDrawn", tag)).toBe("standing");
  expect(await hitsLeft(page, "woodNodes", YARD_TREE.id)).toBe(3);

  // One row below the trunk is the last walkable row before the field's rock edge.
  await sceneCall(page, "placeFarmer", "homestead", { x: YARD_TREE.x, y: YARD_TREE.y + 20 });
  await page.waitForTimeout(500);
  for (const left of [2, 1, 0]) {
    await expect.poll(() => sceneCall(page, "isSwinging")).toBe(false);
    // He walks to the trunk and the camera follows, so the point is read again for every swing.
    const point = await sceneCall(page, "clientPointFor", YARD_TREE.x, YARD_TREE.y);
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => hitsLeft(page, "woodNodes", YARD_TREE.id), { timeout: 10_000 }).toBe(left);
  }
  await expect.poll(() => sceneCall(page, "nodeDrawn", tag)).toBe("spent");

  // The trunk is three tiles wide while it stands; with the tree gone none of them blocks.
  let blockedTiles = 0;
  for (const dx of [-1, 0, 1]) {
    if (await sceneCall(page, "isBlockedAt", { x: YARD_TREE.x + dx * 16, y: YARD_TREE.y })) blockedTiles++;
  }
  expect(blockedTiles).toBe(0);
});

test("a tree felled earlier is already gone when the farm opens", async ({ context, page }) => {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect(
    (await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok(),
  ).toBe(true);
  for (let swing = 0; swing < 3; swing++) {
    const response = await context.request.post("/api/stackacres/actions", {
      data: { action: "chop-tree", nodeId: "homestead-4" },
    });
    expect(response.ok()).toBe(true);
  }
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres));

  await expect.poll(() => sceneCall(page, "nodeDrawn", "tree:homestead-4")).toBe("spent");
  expect(await sceneCall(page, "nodeDrawn", "tree:homestead-3")).toBe("standing");
  expect(await sceneCall(page, "isBlockedAt", TREE_4_FOOT)).toBe(false);
});

test("a bush is walked through, and a house wall still stops you", async ({ context, page }) => {
  await openStackAcres(context, page);
  expect(await sceneCall(page, "isBlockedAt", BUSH)).toBe(false);
  expect(await sceneCall(page, "isBlockedAt", HOUSE_WALL)).toBe(true);

  // A tap on the bush itself is a pick, from whichever side he is nearest. To cross it he is sent to bare ground past it.
  await sceneCall(page, "placeFarmer", "homestead", { x: BUSH.x - 40, y: BUSH.y + 10 });
  await page.waitForTimeout(500);
  const beyond = { x: BUSH.x + 40, y: BUSH.y + 10 };
  const point = await sceneCall(page, "clientPointFor", beyond.x, beyond.y);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(300);
  await expect.poll(() => sceneCall(page, "isWalking"), { timeout: 10_000 }).toBe(false);

  const arrived = await sceneCall(page, "farmerPoint");
  expect(Math.abs(arrived.x - beyond.x)).toBeLessThan(16);
  expect(Math.abs(arrived.y - beyond.y)).toBeLessThan(16);
});

test("picking a bush gives crop seed and leaves it picked over", async ({ context, page }) => {
  await openStackAcres(context, page);
  expect(await sceneCall(page, "nodeDrawn", "forage:homestead-2")).toBe("standing");

  // What the bush is carrying is a pure function of its pick count, so the
  // view can name the seed before the pick -- which is what makes the pick
  // fully predictable client-side (lib/stackacres/forage.ts).
  const before = (await (await context.request.get("/api/stackacres")).json()) as {
    forageNodes?: { nodeId: string; ready: boolean; crop: string }[];
    seedStock?: Record<string, number>;
  };
  const bush = before.forageNodes?.find((node) => node.nodeId === "homestead-2");
  expect(bush?.ready).toBe(true);
  const crop = bush!.crop;
  const held = before.seedStock?.[crop] ?? 0;

  await sceneCall(page, "placeFarmer", "homestead", { x: FORAGE_BUSH.x - 40, y: FORAGE_BUSH.y + 10 });
  await page.waitForTimeout(500);
  const point = await sceneCall(page, "clientPointFor", FORAGE_BUSH.x, FORAGE_BUSH.y - 4);
  await page.mouse.click(point.x, point.y);

  // No popup, unlike a tree or a boulder: a pick is one stoop.
  await expect
    .poll(async () => {
      const view = (await (await context.request.get("/api/stackacres")).json()) as {
        seedStock?: Record<string, number>;
      };
      return view.seedStock?.[crop] ?? 0;
    })
    .toBeGreaterThan(held);

  await expect.poll(() => sceneCall(page, "nodeDrawn", "forage:homestead-2")).toBe("spent");
  // Only that bush: the other three still carry seed.
  expect(await sceneCall(page, "nodeDrawn", "forage:homestead-3")).toBe("standing");
  // And it is still walked through once picked.
  expect(await sceneCall(page, "isBlockedAt", FORAGE_BUSH)).toBe(false);
});
