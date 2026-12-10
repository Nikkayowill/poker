import { expect, type Page } from "./fixtures";

interface TownHandle {
  __stackacres: {
    scene: {
      clientPointFor: (x: number, y: number) => { x: number; y: number };
      placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
      npcSprites: Map<string, { sprite: { x: number; y: number; visible: boolean } }>;
      travelling: boolean;
      pos: { x: number; y: number };
    };
  };
}

async function arrived(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as unknown as TownHandle).__stackacres.scene.travelling), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(300);
}

/**
 * Waits until someone has stopped walking. A new farm starts at 6:00, when the shopkeepers are still on their way out
 * to their stalls, and a tap on a keeper who is mid-walk finds them stepped away instead of opening their shop.
 */
async function standing(page: Page, name: string) {
  const at = () =>
    page.evaluate((who) => {
      const node = (window as unknown as TownHandle).__stackacres.scene.npcSprites.get(who);
      return node?.sprite.visible ? `${Math.round(node.sprite.x)},${Math.round(node.sprite.y)}` : null;
    }, name);
  let last = await at();
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(900);
        const now = await at();
        const still = now !== null && now === last;
        last = now;
        return still;
      },
      { timeout: 60_000, message: `${name} comes to a stop` },
    )
    .toBe(true);
}

/**
 * Stands the farmer just below someone in the City and taps them. The Town Square's shopkeepers keep hours
 * and move between spots, so they are found where they are rather than where area.json first put them.
 */
export async function tapTownPerson(page: Page, name: string) {
  await page.evaluate(() => (window as unknown as TownHandle).__stackacres.scene.placeFarmer("city", { x: 480, y: 520 }));
  await arrived(page);
  await standing(page, name);
  const at = await page.evaluate((who) => {
    const node = (window as unknown as TownHandle).__stackacres.scene.npcSprites.get(who);
    return node?.sprite.visible ? { x: node.sprite.x, y: node.sprite.y } : null;
  }, name);
  expect(at, `${name} is out in the square`).not.toBeNull();
  await page.evaluate((spot) => (window as unknown as TownHandle).__stackacres.scene.placeFarmer("city", spot), { x: at!.x, y: at!.y + 34 });
  await arrived(page);
  const point = await page.evaluate((who) => {
    const { scene } = (window as unknown as TownHandle).__stackacres;
    const node = scene.npcSprites.get(who)!;
    return scene.clientPointFor(node.sprite.x, node.sprite.y - 12);
  }, name);
  await page.mouse.click(point.x, point.y);
}
