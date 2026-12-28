import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, propCentre, tapSettledWorld } from "./farm";

interface Sight {
  base: { x: number; y: number };
  alpha: number;
}

test.use({ viewport: { width: 932, height: 430 } });

function sight(page: Page, tag: string): Promise<Sight | null> {
  return page.evaluate(
    (name) =>
      (window as unknown as { __stackacres: { scene: { propSight: (tag: string) => Sight | null } } }).__stackacres.scene.propSight(name),
    tag,
  );
}

function standAt(page: Page, at: { x: number; y: number }): Promise<void> {
  return page.evaluate(
    (point) =>
      (
        window as unknown as { __stackacres: { scene: { placeFarmer: (area: string, at: { x: number; y: number }) => void } } }
      ).__stackacres.scene.placeFarmer("homestead", point),
    at,
  );
}

const BEHIND: Record<string, { dx: number; dy: number }> = { farmhouse: { dx: 0, dy: -90 }, "tree:homestead-1": { dx: 0, dy: -14 } };

for (const tag of ["farmhouse", "tree:homestead-1"]) {
  test(`${tag} goes see-through while the farmer is behind it`, async ({ context, page }) => {
    await admitGuest(context);
  await openSave(page);
    const start = await sight(page, tag);
    expect(start).not.toBeNull();
    const { base } = start!;

    await standAt(page, { x: base.x + BEHIND[tag].dx, y: base.y + BEHIND[tag].dy });
    await expect.poll(async () => (await sight(page, tag))!.alpha).toBeLessThan(0.6);

    await standAt(page, { x: base.x, y: base.y + 24 });
    await expect.poll(async () => (await sight(page, tag))!.alpha, { timeout: 15_000 }).toBe(1);
  });
}

test("the farmhouse stays solid while the farmer stands in its doorway or beside its wall", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const { base } = (await sight(page, "farmhouse"))!;

  await standAt(page, { x: base.x, y: base.y + 20 });
  await page.waitForTimeout(600);
  expect((await sight(page, "farmhouse"))!.alpha).toBe(1);

  // Beside the east wall, where the roof's edge used to catch his shoulder.
  await standAt(page, { x: base.x + 96, y: base.y - 30 });
  await page.waitForTimeout(600);
  expect((await sight(page, "farmhouse"))!.alpha).toBe(1);
});

test("a bush in the empty corner of the house's picture is the bush, not the house", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const bush = propCentre("homestead", "forage:homestead-2");
  await standAt(page, { x: bush.x + 36, y: bush.y + 30 });
  await page.waitForTimeout(1_200);
  await tapSettledWorld(page, bush);
  await expect(page.getByText(/^Berries only help below|^\+\d+ energy$/)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __stackacres: { scene: { areaName: string } } }).__stackacres.scene.areaName)).toBe("homestead");
});

test("a phone tilted upright and back finds the farmer where he was", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const { base } = (await sight(page, "farmhouse"))!;
  await standAt(page, { x: base.x + 60, y: base.y + 40 });
  const whereabouts = () =>
    page.evaluate(() => {
      const { areaName, pos } = (window as unknown as { __stackacres: { scene: { areaName: string; pos: { x: number; y: number } } } }).__stackacres.scene;
      return { areaName, x: Math.round(pos.x), y: Math.round(pos.y) };
    });
  const before = await whereabouts();

  // The test browser has a mouse, so it is asked for a wider window. A phone is asked to turn.
  const upright = page.getByRole("heading", { name: /Turn your phone sideways|Make this window wider/ });
  await page.setViewportSize({ width: 430, height: 932 });
  await expect(upright).toBeVisible();
  await page.setViewportSize({ width: 932, height: 430 });
  await expect(upright).toHaveCount(0);
  expect(await whereabouts()).toEqual(before);
});
