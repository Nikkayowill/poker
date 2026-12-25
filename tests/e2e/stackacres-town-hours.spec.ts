import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, tapCounter } from "./farm";

/**
 * The Town Square keeps hours: the four who buy and sell are out through the day and indoors at night, and a
 * stall nobody is minding says when it opens.
 */

interface TopdownHandle {
  scene: {
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    npcSprites: Map<string, { sprite: { visible: boolean } }>;
    travelling: boolean;
  };
}

type Handle = { __stackacres: TopdownHandle };

const KEEPERS = ["cora", "hank", "iris", "gus"];
const NEIGHBOURS = ["mabel", "priya", "lena", "tomas", "sam", "felix", "ned", "olive", "hugo", "winnie", "tilly"];
const EVERYONE = [...KEEPERS, ...NEIGHBOURS];

const outAndAbout = (page: Page) =>
  page.evaluate((names) => {
    const { npcSprites } = (window as unknown as Handle).__stackacres.scene;
    return names.filter((name) => npcSprites.get(name)?.sprite.visible);
  }, EVERYONE);

async function inTown(page: Page, hour: number) {
  await page.evaluate((h) => (window as unknown as Handle).__stackacres.scene.setClock(h), hour);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("city", { x: 330, y: 540 }));
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.travelling), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(500);
}

test("the whole square is out at midday and indoors at night", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });

  await inTown(page, 10);
  expect(await outAndAbout(page)).toEqual(expect.arrayContaining(EVERYONE));

  await inTown(page, 2);
  expect(await outAndAbout(page)).toEqual([]);
});

test("a stall with nobody minding it says it is closed", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await inTown(page, 2);

  // The second stall, Cora's, from the pavement in front of it.
  await tapCounter(page, "city", "stall:2");
  await expect(page.getByText("Closed for now. Opens in the morning")).toBeVisible();
});
