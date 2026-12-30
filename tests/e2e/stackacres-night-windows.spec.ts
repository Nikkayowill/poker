import type Phaser from "phaser";
import type { TopdownScene } from "@/components/arcade/stackacres-td/scene";
import { admitGuest, openSave, standAt } from "./farm";
import { expect, test, type Page } from "./fixtures";

test.use({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true });

type FarmWindow = { __stackacres: { scene: TopdownScene } };

async function lights(page: Page) {
  return page.evaluate(() => {
    const { scene } = (window as unknown as FarmWindow).__stackacres;
    const images = scene.children.getChildren().filter((obj): obj is Phaser.GameObjects.Image => obj.type === "Image");
    const lit = images.filter((image) => image.visible && image.alpha > 0);
    return {
      panes: lit.filter((image) => image.texture.key.startsWith("lit:")).map((image) => image.texture.key),
      lamps: lit.filter((image) => image.frame.name === "glow_lamp").length,
      // Include offscreen images so a glow hidden by the camera cannot escape the check.
      blobs: images.filter((image) => image.frame.name === "glow_window").map((image) => image.getCenter()),
      falsePanes: images.filter((image) => /:district-(mill|home-olive|home-manager):/.test(image.texture.key)).map((image) => image.texture.key),
    };
  });
}

test("only glass lights up on building fronts at night", async ({ context, page }, info) => {
  const capture = async (name: string) => {
    // The location banner covers the mill blades on arrival.
    await expect(page.locator(".sa-place-tag")).toBeHidden();
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };
  await admitGuest(context);
  await openSave(page, { hour: 23 });
  await page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.setRainy(false));
  await standAt(page, "homestead", { x: 300, y: 360 });
  await expect.poll(async () => (await lights(page)).panes.length).toBeGreaterThan(0);
  expect((await lights(page)).blobs).toEqual([]);
  await capture("homestead-night");

  // The mill shares a view with the Grain Elevator's windows and a street lamp.
  await standAt(page, "city", { x: 1450, y: 1352 });
  await expect.poll(async () => (await lights(page)).panes).toContainEqual(expect.stringContaining("district-elevator"));
  const town = await lights(page);
  expect(town.lamps).toBeGreaterThan(0);
  expect.soft(town.blobs).toEqual([]);
  expect.soft(town.falsePanes).toEqual([]);
  await capture("mill-night");

  for (const [name, x, y] of [["olive", 590, 1754], ["manager", 1808, 1770]] as const) {
    await standAt(page, "city", { x, y });
    await capture(`${name}-night`);
  }
});
