import { expect, test } from "./fixtures";
import { admitGuest, pickSaveOne, standAt, worldPoint } from "./farm";

// The sign as drawn on the Homestead map.
const SIGN = { x: 1000, top: 70, bottom: 96 };

for (const phone of [
  { viewport: { width: 932, height: 430 }, deviceScaleFactor: 1 },
  { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 },
]) {
  test.describe(`on a ${phone.viewport.width}x${phone.viewport.height} screen`, () => {
    test.use(phone);

    test("the trail sign beside the cave is in the open and says where the Hunting Tags are sold", async ({ context, page }, info) => {
      test.setTimeout(120_000);
      await admitGuest(context);
      await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
      await page.goto("/games/stackacres");
      await pickSaveOne(page);
      await page.waitForFunction(() => "__stackacres" in window, undefined, { timeout: 30_000 });
      await standAt(page, "homestead", { x: 970, y: 90 });
      // The pointer to the woods hangs over the path until the player has been there once.
      await expect(page.locator('[data-gate-pointer="thicket"]')).toBeVisible();
      // The name of the place shows for a moment on arrival.
      await page.waitForTimeout(4_000);
      await page.screenshot({ path: info.outputPath("sign.png") });

      for (const y of [SIGN.top + 2, (SIGN.top + SIGN.bottom) / 2, SIGN.bottom - 2]) {
        const at = await worldPoint(page, { x: SIGN.x, y });
        const on = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, at);
        expect(on, `nothing covers the sign at ${y}`).toBe("CANVAS");
      }
      const post = await worldPoint(page, { x: SIGN.x, y: SIGN.top + 4 });
      await page.mouse.click(post.x, post.y);
      await expect(page.locator("[data-landmark-label]")).toContainText("Hunting Tags are sold at the General Store", { timeout: 3_000 });
    });
  });
}
