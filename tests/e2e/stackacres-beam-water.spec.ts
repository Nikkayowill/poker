import sharp from "sharp";
import { expect, test } from "./fixtures";
import { admitGuest, openSave } from "./farm";
import { HOMESTEAD_DOCK_END } from "@/lib/stackacres-td/field";

test.use({ viewport: { width: 932, height: 430 } });

test("the farm renders the lake with Beam and both generated noise textures", async ({ page, context }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await admitGuest(context);
  await openSave(page, { hour: 12 });
  const keys = await page.evaluate(async at => {
    const { scene } = (window as unknown as { __stackacres: { scene: {
      placeFarmer(area: string, at: { x: number; y: number }): Promise<void>;
      water: { shader: { textures: { key: string }[] } };
    } } }).__stackacres;
    await scene.placeFarmer("homestead", at);
    return scene.water.shader.textures.map(texture => texture.key);
  }, HOMESTEAD_DOCK_END);
  expect(keys).toEqual(["water:homestead:depth", "acres:swell", "acres:ripple", "water:homestead:reflect"]);
  await page.locator(".sa-loading").first().waitFor({ state: "hidden" });
  // Open water just left of the dock. A vertically inverted mask draws
  // nothing here, exposing the flat turquoise ground art.
  await expect.poll(async () => {
    const shot = await page.screenshot({ clip: { x: 260, y: 100, width: 80, height: 32 } });
    const { channels } = await sharp(shot).stats();
    return channels[2].mean - channels[1].mean;
  }).toBeGreaterThan(30);
  await testInfo.attach("Homestead shore", { body: await page.screenshot(), contentType: "image/png" });
  expect(errors).toEqual([]);
});
