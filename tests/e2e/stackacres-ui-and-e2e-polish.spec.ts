import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { mapForArea, placementProblemForArea } from "../../lib/stackacres/empire-buildings";

type SceneHandle = {
  __stackacres: {
    scene: {
      clientPointFor: (x: number, y: number) => { x: number; y: number };
      placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
      areaName: string;
      travelling: boolean;
      isWalking: () => boolean;
    };
  };
};

async function admit(context: BrowserContext) {
  const profile = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect((await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.profile.id, allowed: true } })).ok()).toBe(true);
  expect((await context.request.post("/api/admin/gold/adjust", { data: { profileId: profile.profile.id, delta: 400_000 } })).ok()).toBe(true);
  return profile.profile.id;
}

async function openFarm(context: BrowserContext, page: Page) {
  await admit(context);
  await context.request.post("/api/profile/onboarding");
  await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

async function tapMap(page: Page, x: number, y: number) {
  const point = await page.evaluate((at) => (window as unknown as SceneHandle).__stackacres.scene.clientPointFor(at.x, at.y), { x, y });
  await page.mouse.click(point.x, point.y);
}

test("places a zoned Homestead building through the authoritative action", async ({ context }) => {
  const profileId = await admit(context);
  const wood = await context.request.post("/api/admin/stackacres-items", { data: { profileId, item: "wood", delta: 4 } });
  expect(wood.ok()).toBe(true);
  const map = mapForArea("homestead");
  let at: { tx: number; ty: number } | undefined;
  for (let ty = 0; ty < map.height && !at; ty += 1) {
    for (let tx = 0; tx < map.width; tx += 1) {
      if (placementProblemForArea("homestead", "fence", tx, ty, []) === null) { at = { tx, ty }; break; }
    }
  }
  expect(at).toBeDefined();
  const bought = await context.request.post("/api/stackacres/actions", { data: { action: "buy-building", area: "homestead", kind: "fence", ...at } });
  expect(bought.ok(), await bought.text()).toBe(true);
  const snapshot = (await (await context.request.get("/api/stackacres")).json()) as { empire: { buildings: { area?: string; tx: number | null; ty: number | null }[] } };
  expect(snapshot.empire.buildings.some((building) => building.area === "homestead" && building.tx === at!.tx && building.ty === at!.ty)).toBe(true);
});

test("enters the Deep Woods and buys a hunting tag", async ({ context, page }) => {
  await openFarm(context, page);
  // Land at the cave's authored spawn, the same route handoff used after the
  // player walks through the Homestead exit. The scene helper avoids making
  // this smoke spec depend on camera easing or pathfinding timing.
  await page.evaluate(() => (window as unknown as SceneHandle).__stackacres.scene.placeFarmer("thicket", { x: 320, y: 430 }));
  await expect.poll(() => page.evaluate(() => (window as unknown as SceneHandle).__stackacres.scene.travelling ? "" : (window as unknown as SceneHandle).__stackacres.scene.areaName)).toBe("thicket");
  await expect(page.locator(".sa-place-tag")).toHaveText("The Deep Woods");
  const tag = await context.request.post("/api/stackacres/actions", { data: { action: "buy-hunting-tag" } });
  expect(tag.ok(), await tag.text()).toBe(true);
  const snapshot = (await (await context.request.get("/api/stackacres")).json()) as { inventory: Record<string, number> };
  expect(snapshot.inventory.hunting_tag).toBeGreaterThan(0);
});

test("walks through the City's inn door into the real Lantern Lounge room", async ({ context, page }) => {
  await openFarm(context, page);
  await page.evaluate(() => (window as unknown as SceneHandle).__stackacres.scene.placeFarmer("city", { x: 298, y: 520 }));
  await tapMap(page, 298, 486);
  await expect.poll(() => page.evaluate(() => {
    const scene = (window as unknown as SceneHandle).__stackacres.scene;
    return scene.travelling ? "" : scene.areaName;
  })).toBe("lounge");
  await expect(page.locator(".sa-place-tag")).toHaveText("The Lantern Lounge");
  await page.waitForTimeout(700);
  await page.screenshot({ path: test.info().outputPath("inside-lounge.png") });
  await tapMap(page, 208, 160);
  await expect(page.getByRole("heading", { name: "Choose your table" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the lounge" }).click();
  // Out through the doorway, back in front of the inn.
  await tapMap(page, 208, 230);
  await expect.poll(() => page.evaluate(() => (window as unknown as SceneHandle).__stackacres.scene.isWalking())).toBe(false);
  await tapMap(page, 208, 248);
  await expect.poll(() => page.evaluate(() => {
    const scene = (window as unknown as SceneHandle).__stackacres.scene;
    return scene.travelling ? "" : scene.areaName;
  })).toBe("city");
});

test("returns to the inside of the Lounge from ?lounge=1 and offers the card tables", async ({ context, page }) => {
  await admit(context);
  await context.request.post("/api/profile/onboarding");
  await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres?lounge=1");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await expect(page.locator(".sa-place-tag")).toHaveText("The Lantern Lounge", { timeout: 60_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tapMap(page, 208, 160);
  await expect(page.getByRole("heading", { name: "Choose your table" })).toBeVisible();
  await expect(page.getByText("Shared Gold:")).toBeVisible();
  await expect(page.getByRole("link", { name: /Texas Hold'em/ })).toHaveAttribute("href", "/?from=stackacres");
  await expect(page.getByRole("link", { name: /1v1 Duels/ })).toHaveAttribute("href", "/games/heads-up?from=stackacres");
});
