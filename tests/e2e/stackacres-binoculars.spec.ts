import type { WoodsPick } from "@/components/arcade/stackacres-td/deep-woods";
import type { HuntAimOptions } from "@/components/arcade/stackacres-td/hunt-aim-scene";
import type { Band, BandAnimal } from "@/lib/stackacres/hunt-band";
import type { HuntingWeapon } from "@/lib/stackacres/hunting";
import { admitGuest, exitOf, openSave, standAt, tapShopkeeper } from "./farm";
import { expect, test, type Page } from "./fixtures";

type Point = { x: number; y: number };
interface WoodsScene {
  pos: Point;
  woods: { bands: Map<string, { ground: { band: Band; hidden(from: Point, to: Point): boolean } }>; marked: { animalId: number } | null };
  setBinoculars(up: boolean): boolean;
  isBlockedAt(at: Point): boolean;
  woodsPick(at: Point | null, weapon: HuntingWeapon): WoodsPick | null;
  clientPointFor(x: number, y: number): Point;
  game: { scene: { getScene(key: string): { options: HuntAimOptions } | null } };
}
type Handle = { __stackacres: { scene: WoodsScene } };

/** Position the farmer with a clear line to the same animal before and after closing distance. */
function standWithinSight(page: Page, animalId: number | null, range: number) {
  return page.evaluate(({ animalId, range }) => {
    const { scene } = (window as unknown as Handle).__stackacres;
    const { band, hidden } = scene.woods.bands.get("warren")!.ground;
    const animal = animalId === null ? band.animals.find((candidate) => !candidate.young)! : band.animals[animalId];
    const spot = Array.from({ length: 48 }, (_, i) => {
      const turn = i * Math.PI / 24;
      const x = Math.cos(turn);
      const y = Math.sin(turn);
      return { at: { x: animal.x + x * range, y: animal.y + y * range }, downwind: x * band.wind.x + y * band.wind.y };
    }).filter(({ at }) => !scene.isBlockedAt(at) && !hidden(at, animal)).sort((a, b) => b.downwind - a.downwind)[0];
    if (!spot) throw new Error(`No clear path ${range} pixels from the warren animal`);
    scene.pos = spot.at;
    return { id: animal.id, species: animal.species };
  }, { animalId, range });
}

function animalPoint(page: Page, id: number) {
  return page.evaluate((animalId) => {
    const { scene } = (window as unknown as Handle).__stackacres;
    const animal: BandAnimal = scene.woods.bands.get("warren")!.ground.band.animals[animalId];
    return scene.clientPointFor(animal.x, animal.y - 12);
  }, id);
}

test("binoculars mark a distant animal and the bow raises on the same animal in range", async ({ page, context }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await admitGuest(context);
  const bow = await context.request.post("/api/stackacres/actions", { data: { action: "buy-hunting-weapon", weapon: "bow" } });
  expect(bow.ok(), await bow.text()).toBe(true);
  const pair = await context.request.post("/api/stackacres/actions", { data: { action: "buy-equipment", kind: "binoculars" } });
  expect(pair.ok(), await pair.text()).toBe(true);
  await openSave(page, { hour: 11 });
  await standAt(page, "thicket", exitOf("homestead", "thicket").spawn);
  const requests: unknown[] = [];
  page.on("request", (request) => {
    if (request.postData()?.includes('"start-hunt"')) requests.push(request.postDataJSON());
  });

  const animal = await standWithinSight(page, null, 113);
  await page.getByRole("button", { name: "Binoculars", exact: true }).click();
  const toolbar = page.getByLabel("Wildlife spotting");
  await expect(toolbar.getByRole("button", { name: "Lower binoculars" })).toBeVisible();
  await expect.poll(async () => {
    const at = await animalPoint(page, animal.id);
    // Use the actual viewport control. Retrying lets the game finish revealing the animal through the lenses.
    if (at.x >= 0 && at.x < 844 && at.y >= 0 && at.y < 325) await page.mouse.click(at.x, at.y);
    return toolbar.getByRole("status").textContent({ timeout: 500 }).catch(() => null);
  }).toContain("Too far");
  expect(requests).toHaveLength(0);
  await expect(toolbar.getByRole("button", { name: "Raise the bow" })).toHaveCount(0);

  await toolbar.getByRole("button", { name: "Lower binoculars" }).click();
  const chosen = () => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.woods.marked?.animalId);
  expect(await chosen()).toBe(animal.id);
  await standWithinSight(page, animal.id, 75);
  await expect(toolbar.getByRole("button", { name: "Raise the bow" })).toBeVisible();
  const picked = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.woodsPick(null, "bow")?.animalId);
  expect(picked).toBe(animal.id);
  await toolbar.getByRole("button", { name: "Raise the bow" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as Handle).__stackacres.scene.game.scene.getScene("stackacres-hunt-aim")?.options.species,
  )).toBe(animal.species);
  expect(requests).toEqual([expect.objectContaining({ weapon: "bow", encounter: expect.objectContaining({ habitat: "warren" }) })]);
});

test.describe("binoculars on a short phone", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

  test("the General Store unlocks spotting on touch without a weapon", async ({ page, context }) => {
    await admitGuest(context);
    await openSave(page, { hour: 11 });
    await standAt(page, "thicket", exitOf("homestead", "thicket").spawn);
    await expect(page.getByLabel("Wildlife spotting")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setBinoculars(true))).toBe(false);

    await standAt(page, "generalstore", { x: 216, y: 136 });
    await tapShopkeeper(page, "nell");
    const store = page.getByRole("dialog", { name: "General Store" });
    await store.getByRole("tab", { name: "Hunting" }).tap();
    const pair = store.getByTestId("sa-buy-binoculars");
    await expect(pair.locator(".sa-store-cost")).toHaveText("150 Gold");
    await pair.getByRole("button", { name: "Buy" }).tap();
    await expect(pair.getByRole("button", { name: "Owned" })).toBeDisabled();
    await store.getByRole("button", { name: "Close" }).tap();
    await standAt(page, "thicket", exitOf("homestead", "thicket").spawn);
    await page.setViewportSize({ width: 568, height: 320 });
    const open = page.getByRole("button", { name: "Binoculars", exact: true });
    await open.tap();
    const toolbar = page.getByRole("toolbar", { name: "Wildlife spotting" });
    await expect(toolbar.getByRole("button", { name: "Mark animal" })).toBeInViewport({ ratio: 1 });
    await expect(toolbar.getByRole("button", { name: "Lower binoculars" })).toBeInViewport({ ratio: 1 });
    await toolbar.getByRole("button", { name: "Mark animal" }).tap();
    await toolbar.getByRole("button", { name: "Lower binoculars" }).tap();
    await expect(open).toBeInViewport({ ratio: 1 });
  });
});
