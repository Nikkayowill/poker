import type Phaser from "phaser";
import type { TopdownScene } from "@/components/arcade/stackacres-td/scene";
import { admitGuest, openSave, standAt } from "./farm";
import { expect, test, type Page } from "./fixtures";

test.use({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true });

type FarmWindow = { __stackacres: { scene: TopdownScene } };

async function capture(page: Page, name: string) {
  // The location banner covers the mill blades on arrival.
  await expect(page.locator(".sa-place-tag")).toBeHidden();
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

async function lights(page: Page) {
  return page.evaluate(() => {
    const { scene } = (window as unknown as FarmWindow).__stackacres;
    const images = scene.children.getChildren().filter((obj): obj is Phaser.GameObjects.Image => obj.type === "Image");
    const lit = images.filter((image) => image.visible && image.alpha > 0);
    const post = lit.find((image) => image.frame.name === "lamp-post");
    return {
      postLit: !!post && lit.some((image) => image.frame.name === "glow_lamp" && Math.floor(image.getCenter().x) === post.x)
        && lit.some((image) => image.texture.key === "light-pool" && image.x === post.x),
      panes: lit.filter((image) => image.texture.key.startsWith("lit:")).map((image) => image.texture.key),
      lamps: lit.filter((image) => image.frame.name === "glow_lamp").length,
      rays: lit.filter((image) => image.texture.key === "sun-ray").length,
      drops: images.filter((image) => image.texture.key === "rain-drop").length,
      splashes: images.filter((image) => image.texture.key.startsWith("rain-splash")).length,
      totals: {
        lamps: images.filter((image) => image.frame.name === "glow_lamp").length,
        pools: images.filter((image) => image.texture.key === "light-pool").length,
        panes: images.filter((image) => image.texture.key.startsWith("lit:")).length,
      },
      // Include offscreen images so a glow hidden by the camera cannot escape the check.
      blobs: images.filter((image) => image.frame.name === "glow_window").map((image) => image.getCenter()),
      falsePanes: images.filter((image) => /:district-(mill|home-olive|home-manager):/.test(image.texture.key)).map((image) => image.texture.key),
    };
  });
}

test("only glass lights up on building fronts at night", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 23 });
  await page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.setRainy(false));
  await standAt(page, "homestead", { x: 300, y: 360 });
  await expect.poll(async () => (await lights(page)).panes.length).toBeGreaterThan(0);
  expect((await lights(page)).blobs).toEqual([]);
  await capture(page, "homestead-night");

  // The mill shares a view with the Grain Elevator's windows and a street lamp.
  await standAt(page, "city", { x: 1450, y: 1352 });
  await expect.poll(async () => (await lights(page)).panes).toContainEqual(expect.stringContaining("district-elevator"));
  const town = await lights(page);
  expect(town.lamps).toBeGreaterThan(0);
  expect.soft(town.blobs).toEqual([]);
  expect.soft(town.falsePanes).toEqual([]);
  await capture(page, "mill-night");

  for (const [name, x, y] of [["olive", 590, 1754], ["manager", 1808, 1770]] as const) {
    await standAt(page, "city", { x, y });
    await capture(page, `${name}-night`);
  }
});

test("moving a lamp and travelling in rain leave no extra lights or weather behind", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 12 });
  const yard = { x: 300, y: 360 };
  const rain = (on: boolean) => page.evaluate((on) => (window as unknown as FarmWindow).__stackacres.scene.setRainy(on), on);
  await standAt(page, "homestead", yard);
  await rain(false);
  await expect.poll(async () => (await lights(page)).rays).toBeGreaterThan(0);
  const clear = await lights(page);
  expect(clear).toMatchObject({ lamps: 0, panes: [], drops: 0, splashes: 0 });
  await capture(page, "yard-clear");

  await rain(true);
  await expect.poll(async () => (await lights(page)).drops).toBeGreaterThan(0);
  const wet = await lights(page);
  expect(wet.rays).toBe(0);
  expect(wet.panes.length).toBeGreaterThan(0);
  await capture(page, "yard-rain");

  // Exercise the renderer with a local piece, without buying or saving anything.
  const lamp = { id: "test-lamp", area: "homestead", kind: "lamp-post", tx: 21, ty: 22 } as const;
  await page.evaluate((piece) => (window as unknown as FarmWindow).__stackacres.scene.setEmpireBuildings([piece]), lamp);
  const placed = { ...wet.totals, lamps: wet.totals.lamps + 1, pools: wet.totals.pools + 1 };
  await expect.poll(() => lights(page)).toMatchObject({ postLit: true, totals: placed });
  await capture(page, "lamp-before-move");
  await page.evaluate((piece) => (window as unknown as FarmWindow).__stackacres.scene.setBuildGhost({
    movingId: piece.id, kind: piece.kind, tx: 13, ty: piece.ty, ok: true,
  }), lamp);
  expect((await lights(page)).totals).toEqual(wet.totals);
  await page.evaluate((piece) => {
    const { scene } = (window as unknown as FarmWindow).__stackacres;
    scene.setEmpireBuildings([{ ...piece, tx: 13 }]);
    scene.setBuildGhost(null);
  }, lamp);
  await expect.poll(() => lights(page)).toMatchObject({ postLit: true, totals: placed });
  await capture(page, "lamp-after-move");
  await page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.setEmpireBuildings([]));
  expect((await lights(page)).totals).toEqual(wet.totals);

  for (let visit = 0; visit < 2; visit++) {
    await standAt(page, "lounge", { x: 208, y: 230 });
    const indoors = await lights(page);
    expect(indoors).toMatchObject({ rays: 0, drops: 0, splashes: 0, totals: { panes: 0 } });
    expect(indoors.lamps).toBeGreaterThan(0);
    if (visit === 0) await capture(page, "lounge-rain");
    await standAt(page, "homestead", yard);
    await expect.poll(async () => (await lights(page)).drops).toBe(wet.drops);
    expect((await lights(page)).totals).toEqual(wet.totals);
  }
  await rain(false);
  await expect.poll(() => lights(page)).toMatchObject({ lamps: 0, panes: [], drops: 0, splashes: 0, totals: clear.totals });
  await capture(page, "yard-clear-again");
});
