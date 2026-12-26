import { expect, test } from "./fixtures";
import { grantAccess, pickSaveOne, unlockAdmin } from "./farm";

/**
 * The signpost beside the Deep Woods cave on the Homestead: a tap on it shows what it says, through the same
 * name label the buildings use. Its words are in lib/stackacres-td/landmark-names.ts.
 */

test.use({ viewport: { width: 932, height: 430 } });

test("the trail sign beside the cave says where the Hunting Tags are sold", async ({ context, page }) => {
  test.setTimeout(120_000);
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await pickSaveOne(page);
  await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres), undefined, { timeout: 30_000 });

  type Scene = { placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>; clientPointFor: (x: number, y: number) => { x: number; y: number } };
  const inScene = <T,>(run: (scene: Scene) => T) =>
    page.evaluate(`(${run.toString()})(window.__stackacres.scene)`) as Promise<Awaited<T>>;

  // Stand on the open grass west of the cave, where the camera has the sign in view, and tap the post.
  await inScene((scene) => scene.placeFarmer("homestead", { x: 970, y: 90 }));
  await page.waitForTimeout(1500);
  const post = await inScene((scene) => scene.clientPointFor(1008, 26));
  await page.mouse.click(post.x, post.y);
  await expect(page.locator("[data-landmark-label]")).toContainText("Hunting Tags are sold at the Supply Store", { timeout: 3_000 });
});
