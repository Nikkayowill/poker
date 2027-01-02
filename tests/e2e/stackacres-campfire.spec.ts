import { expect, test, type BrowserContext } from "./fixtures";
import { admitGuest, openSave, setGold, standAt, tapCounter, tapSettledWorld } from "./farm";
import { grant, must, read } from "./stackacres-api";

test.use({ actionTimeout: 12_000 });

async function exhaust(context: BrowserContext) {
  for (let i = 0; i < 20; i++) {
    const cast = await context.request.post("/api/stackacres/bite", {
      data: { castId: crypto.randomUUID(), water: "lake", bait: false, cast: 0.5 },
    });
    expect(cast.ok()).toBe(true);
  }
}

test("cook the first catch at zero energy at a free campfire and use the starter stove", async ({ context, page }) => {
  const id = await admitGuest(context);
  await grant(context, id, "bluegill", 2);
  await exhaust(context);
  await openSave(page);
  await expect(page.getByRole("button", { name: "Open Lunch Bag" })).toHaveCount(0);
  await standAt(page, "homestead", { x: 52 * 16 + 8, y: 14 * 16 + 8 });
  await page.locator(".sa-kit-key").click({ delay: 600 });
  await page.getByRole("button", { name: "Bag", exact: true }).click();
  await page.getByRole("button", { name: /Set up campfire/ }).click();
  const fire = { x: 49 * 16 + 8, y: 12 * 16 + 8 };
  await tapSettledWorld(page, fire);
  await page.getByRole("button", { name: "Put it here" }).click();
  await expect.poll(async () => (await read(context))).toMatchObject({
    empire: { buildings: expect.arrayContaining([expect.objectContaining({ kind: "campfire", tx: 49, ty: 12 })]) },
    energy: { level: 0 },
  });
  await tapSettledWorld(page, fire);
  for (const [name, energy] of [["Campfire", 10], ["Your House", 20]] as const) {
    if (name === "Your House") await tapCounter(page, "farmhouse", "farmhouse");
    const dialog = page.getByRole("dialog", { name });
    await dialog.getByLabel("Fish or snack to cook").selectOption("bluegill");
    await dialog.getByRole("button", { name: "Cook & eat" }).click();
    await expect(dialog).toContainText(`Energy ${energy}/100`);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
  }
  expect((await read(context)).inventory.bluegill ?? 0).toBe(0);
});

test("pack a bakery loaf and freshly cooked snack, then eat both in town", async ({ context, page }) => {
  const id = await admitGuest(context);
  await setGold(context.request, { id, goldBalance: (await read(context)).profile.goldBalance }, 3000);
  await must(context, { action: "buy-equipment", kind: "lunch_bag" });
  await must(context, { action: "buy-bakery-bread" });
  await grant(context, id, "meat", 1);
  await exhaust(context);
  await openSave(page);
  await tapCounter(page, "farmhouse", "farmhouse");
  const house = page.getByRole("dialog", { name: "Your House" });
  await house.getByRole("button", { name: /Pack Bread, \+20 energy/ }).click();
  await expect(house).toContainText("1/3");
  await house.getByLabel("Fish or snack to cook").selectOption("seared_meat");
  await house.getByRole("button", { name: "Cook & pack" }).click();
  await expect(house).toContainText("2/3");
  await house.getByRole("tab", { name: "Eat", exact: true }).click();
  await expect(house.getByRole("button", { name: /Eat 1 Seared Meat/ })).toBeVisible();
  await house.getByRole("button", { name: "Close", exact: true }).click();
  await standAt(page, "city", { x: 1568, y: 672 });
  const reminder = page.getByRole("button", { name: "Open Lunch Bag" });
  await reminder.click();
  const bag = page.getByRole("group", { name: "Bag" });
  await expect(bag).toContainText("Energy 0/100");
  const bread = bag.getByRole("button", { name: /Eat 1 Bread/ });
  await expect(bread).toBeFocused();
  await bread.click();
  await expect(bag).toContainText("Energy 20/100");
  await bag.getByRole("button", { name: "Close", exact: true }).click();
  await expect(reminder).toHaveCount(0);
  await page.getByRole("button", { name: "Bag", exact: true }).click();
  await bag.getByRole("button", { name: /Eat 1 Seared Meat/ }).click();
  await expect(bag).toContainText("Energy 32/100");
});

test.describe("Lunch in the Farm menu", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

  test("all menu icons line up and the last available slot can be filled on a short phone", async ({ context, page }) => {
    const id = await admitGuest(context);
    await setGold(context.request, { id, goldBalance: (await read(context)).profile.goldBalance }, 3000);
    await must(context, { action: "buy-equipment", kind: "lunch_bag" });
    for (let i = 0; i < 3; i++) {
      await must(context, { action: "buy-bakery-bread" });
      if (i < 2) await must(context, { action: "pack", item: "bread" });
    }
    await openSave(page);
    await page.setViewportSize({ width: 568, height: 320 });
    await page.getByRole("button", { name: "More", exact: true }).tap();
    const menu = page.getByRole("dialog", { name: "Farm menu" });
    const tabs = menu.getByRole("tablist", { name: "Farm menu sections" }).getByRole("tab");
    await expect(tabs).toHaveText(["Farm", "Board", "Items", "Friends", "Progress", "Settings"]);
    const icons = tabs.locator("svg.sa-section-art");
    await expect(icons).toHaveCount(await tabs.count());
    const bounds = await icons.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    for (const [i, box] of bounds.entries()) {
      expect(box.x).toBe(bounds[0].x);
      expect(box.width).toBe(bounds[0].width);
      expect(box.y).toBeCloseTo(bounds[0].y + i * (bounds[1].y - bounds[0].y), 0);
    }
    await expect(tabs.last()).toBeInViewport({ ratio: 1 });
    await menu.getByRole("tab", { name: "Items" }).tap();
    const items = menu.getByRole("tabpanel", { name: "Items", exact: true });
    await expect(items.getByRole("heading", { name: "Inventory" })).toBeVisible();
    await expect(items.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
    await items.getByRole("button", { name: "Bread, 1 held" }).tap();
    const pack = menu.getByRole("button", { name: /Pack Bread/ });
    await expect(pack).toBeInViewport({ ratio: 1 });
    await pack.tap();
    await expect(menu).toContainText("3/3 packed");
    await expect(pack).toHaveCount(0);
    await expect(menu.locator("[data-packed-meal]")).toHaveCount(3);
    await expect(menu.locator("[data-packed-meal]").first()).toBeDisabled();
    await expect(menu).toContainText("Energy full");
  });
});
