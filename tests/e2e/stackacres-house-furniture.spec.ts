import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, standAt, tapSettledWorld } from "./farm";

const T = 16;
const square = (tx: number, ty: number) => ({ x: tx * T + T / 2, y: ty * T + T / 2 });
const bar = (page: Page) => page.locator(".sa-build-bar");
const pick = (page: Page, name: string) => page.locator(".sa-build-item").filter({ has: page.getByRole("heading", { name, exact: true }) }).getByRole("button").click();

test.use({ actionTimeout: 10_000 });

interface Scene {
  areaName: string;
  area: { props: { tag?: string; blocks: [number, number][]; frame: string }[] };
}

const props = (page: Page) =>
  page.evaluate(() => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.area.props.map(({ tag, blocks, frame }) => ({ tag, blocks, frame })));

async function goHome(page: Page) {
  await standAt(page, "farmhouse", square(9, 8));
}

for (const [device, viewport] of [["phone", { width: 844, height: 390 }], ["PC", { width: 1280, height: 720 }]] as const) {
  test(`furniture moves, stores and comes back on a ${device}`, async ({ context, page }) => {
    await page.setViewportSize(viewport);
    await admitGuest(context);
    await openSave(page, { hour: 10 });
    await goHome(page);
    await page.screenshot({ path: `test-results/house-${device}-start.png` });

    await page.getByRole("button", { name: "Arrange" }).click();
    await tapSettledWorld(page, square(15, 3));
    await tapSettledWorld(page, square(15, 6));
    await page.screenshot({ path: `test-results/house-${device}-placing.png` });
    await page.getByRole("button", { name: "Put it here" }).click();
    await expect.poll(async () => (await props(page)).find((p) => p.tag === "bed")?.blocks[0]).toEqual([15, 6]);

    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.screenshot({ path: `test-results/house-${device}-tray.png` });
    await pick(page, "Sofa");
    await page.getByRole("button", { name: "Put it here" }).click();
    await expect.poll(async () => (await props(page)).filter((p) => p.frame === "sofa").length).toBe(1);

    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("tab", { name: "Rugs and walls" }).click();
    await pick(page, "World Map");
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/house-${device}-wall.png` });
    await tapSettledWorld(page, square(4, 1));
    await expect(bar(page)).toContainText("Something's already there.");
    await expect(page.getByRole("button", { name: "Put it here" })).toBeDisabled();
    await page.screenshot({ path: `test-results/house-${device}-refused.png` });
    await page.getByRole("button", { name: "Cancel" }).click();

    await openSave(page, { hour: 10 });
    await goHome(page);
    await expect.poll(async () => (await props(page)).find((p) => p.tag === "bed")?.blocks[0]).toEqual([15, 6]);
    expect((await props(page)).filter((p) => p.frame === "sofa")).toHaveLength(1);

    await page.getByRole("button", { name: "Arrange" }).click();
    await page.getByRole("button", { name: "Clear room" }).click();
    await page.getByRole("button", { name: "Clear it" }).click();
    await expect.poll(async () => (await props(page)).length).toBe(0);
    await page.screenshot({ path: `test-results/house-${device}-empty.png` });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await pick(page, "Double Bed");
    await page.getByRole("button", { name: "Put it here" }).click();
    await expect.poll(async () => (await props(page)).map((p) => p.tag)).toEqual(["bed"]);
    await bar(page).getByRole("button", { name: "Done" }).click();
    await page.screenshot({ path: `test-results/house-${device}-after.png` });
  });
}

test("moves keep their order when the connection is slow, and the farmer is never boxed in", async ({ context, page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await admitGuest(context);
  await openSave(page, { hour: 10 });
  await goHome(page);
  await page.waitForTimeout(1_000);
  await page.route("**/api/stackacres/actions", async (route) => {
    await new Promise((done) => setTimeout(done, 1_200));
    await route.continue();
  });

  await page.getByRole("button", { name: "Arrange" }).click();
  // The bed leaves, and the wardrobe takes its square before the server has heard about the bed.
  await tapSettledWorld(page, square(15, 3));
  await tapSettledWorld(page, square(13, 7));
  await page.getByRole("button", { name: "Put it here" }).click();
  await tapSettledWorld(page, square(13, 2));
  await tapSettledWorld(page, square(15, 2));
  await page.getByRole("button", { name: "Put it here" }).click();
  // The coffee table goes where the farmer stands. Straight in front of the door it would seal the room.
  await tapSettledWorld(page, square(9, 6));
  await tapSettledWorld(page, square(9, 8));
  await expect(bar(page)).toContainText("Leave a way from the door");
  await tapSettledWorld(page, square(8, 8));
  await page.getByRole("button", { name: "Put it here" }).click();

  const placed = async () => {
    const now = await props(page);
    const at = (frame: string) => now.filter((p) => p.frame === frame).map((p) => p.blocks[0]);
    return [at("bed"), at("wardrobe"), at("coffee-table")];
  };
  const wanted = [[[13, 7]], [[15, 2]], [[8, 8]]];
  expect(await placed()).toEqual(wanted);
  const farmer = await page.evaluate(() => (window as unknown as { __stackacres: { scene: { pos: { x: number; y: number } } } }).__stackacres.scene.pos);
  expect([Math.floor(farmer.x / T), Math.floor(farmer.y / T)]).not.toEqual([9, 8]);

  // Two new pieces in a row: the second knows about the first before the server does.
  for (const [name, at] of [["Vase", square(14, 5)], ["Globe", square(14, 5)]] as const) {
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("tab", { name: "Decor" }).click();
    await pick(page, name);
    await tapSettledWorld(page, at);
    if (name === "Vase") await page.getByRole("button", { name: "Put it here" }).click();
  }
  await expect(bar(page)).toContainText("Something's already there.");
  await tapSettledWorld(page, square(16, 6));
  await page.getByRole("button", { name: "Put it here" }).click();
  await page.waitForTimeout(8_000);
  const decor = (await props(page)).filter((p) => p.frame === "vase" || p.frame === "globe").map((p) => p.blocks[0]);
  expect(decor).toEqual([[14, 5], [16, 6]]);
  await expect(bar(page)).toContainText("Tap anything to move it.");
  expect(await placed()).toEqual(wanted);

  await page.unroute("**/api/stackacres/actions");
  await openSave(page, { hour: 10 });
  await goHome(page);
  expect(await placed()).toEqual(wanted);
});
