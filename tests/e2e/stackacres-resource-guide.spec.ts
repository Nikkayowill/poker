import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { grant, must, read } from "./stackacres-api";
import { admitGuest, enterFarm, grantAccess, openSave, setGold, unlockAdmin } from "./farm";

test.use({ viewport: { width: 1280, height: 800 } });

async function openStackAcresWithWood(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);

  for (let swing = 0; swing < 3; swing += 1) {
    const chopped = await context.request.post("/api/stackacres/actions", {
      data: { action: "chop-tree", nodeId: "homestead-1" },
    });
    expect(chopped.ok()).toBe(true);
  }

  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
    }
  });
  await enterFarm(page);
}

async function openGuide(page: Page) {
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("tab", { name: "Items" }).click();
  return page.getByRole("tabpanel", { name: "Items" });
}

test("the Items tab opens in the farm menu without opening other screens", async ({ context, page }) => {
  await openStackAcresWithWood(context, page);

  const guide = await openGuide(page);
  await expect(guide).toBeVisible();

  await guide.getByRole("button", { name: /^Wood, \d+ held$/ }).click();
  const detail = guide;
  await expect(detail.getByText(/^You have [1-9]/)).toBeVisible();

  const uses = detail.getByRole("list", { name: "Uses" });
  await expect(uses.getByText("Build the Feed Grinder")).toBeVisible();
  await expect(uses.getByText("Build the Loom")).toBeVisible();

  const sources = detail.getByRole("list", { name: "Sources" });
  await expect(sources.getByText("Chop the trees on the Homestead")).toBeVisible();
  await expect(sources.getByText(/Not open yet/)).toHaveCount(0);

  await expect(guide.getByRole("button", { name: /^Open the / })).toHaveCount(0);
});

test("Stone names the boulders it comes from, now that they are on the map", async ({ context, page }) => {
  await openStackAcresWithWood(context, page);

  const guide = await openGuide(page);
  await guide.getByRole("button", { name: /^Show all \d+ items$/ }).click();
  await guide.getByRole("button", { name: /^Stone, 0 held$/ }).click();

  const sources = guide.getByRole("list", { name: "Sources" });
  await expect(guide.getByRole("button", { name: "Back to items" })).toBeInViewport();
  await expect(sources.getByText(/boulders/)).toBeVisible();
  await expect(sources.getByText(/Not open yet/)).toHaveCount(0);
});

test("an empty inventory keeps the guide optional and the filters explain where to start", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const items = await openGuide(page);
  await expect(items.getByRole("tab")).toHaveCount(0);
  await expect(items).toContainText("Your inventory is empty");
  await expect(items.locator(".sa-guide-item")).toHaveCount(0);
  await items.getByRole("button", { name: /^Show all \d+ items$/ }).click();
  await expect(items.getByRole("button", { name: "Stone, 0 held" })).toBeVisible();
  await expect(items.getByRole("heading", { name: "Item guide" })).toBeInViewport();
  await expect(items.getByRole("button", { name: "Only what I have" })).toBeInViewport();
  await items.getByRole("button", { name: "Only what I have" }).click();
  await expect(items).toContainText("Your inventory is empty");
  const filters = items.getByRole("group", { name: "Filter inventory" });
  await filters.getByRole("button", { name: "Lunch" }).press("Enter");
  await expect(items).toContainText("General Store");
  await filters.getByRole("button", { name: "Fish" }).press("Space");
  await expect(items).toContainText("No fish on hand");
  await expect(items.getByRole("button", { name: "Fish Log" })).toBeVisible();
});

test("food and fish open directly and the filters narrow the same inventory", async ({ context, page }) => {
  const id = await admitGuest(context);
  await grant(context, id, "bluegill", 2);
  await setGold(context.request, { id, goldBalance: (await read(context)).profile.goldBalance }, 3000);
  await must(context, { action: "buy-bakery-bread" });
  await grant(context, id, "wood", 3);
  await openSave(page);
  await page.setViewportSize({ width: 568, height: 320 });
  const items = await openGuide(page);
  const list = items.getByRole("list", { name: "Items on hand" });
  const fish = list.getByRole("button", { name: "Bluegill, 2 held" });
  const food = list.getByRole("button", { name: "Bread, 1 held" });
  const back = items.getByRole("button", { name: "Back to items" });
  const filter = (name: string) => items.getByRole("button", { name, exact: true });
  await expect(list.getByRole("button")).toHaveCount(3);
  await expect(fish).toBeInViewport({ ratio: 1 });
  await expect(food).toBeInViewport({ ratio: 1 });
  await fish.click();
  await expect(items.getByRole("button", { name: "Fish Log" })).toBeVisible();
  await expect(items.getByRole("list", { name: "Uses" })).toContainText(/Grill/i);
  await back.click();
  await filter("Lunch").click();
  await expect(list.getByRole("button")).toHaveCount(1);
  await food.click();
  await expect(items).toContainText("General Store");
  await back.click();
  await expect(filter("Lunch")).toHaveAttribute("aria-pressed", "true");
  await filter("Fish").click();
  await expect(list.getByRole("button")).toHaveCount(1);
  await fish.click();
  await back.click();
  await expect(filter("Fish")).toHaveAttribute("aria-pressed", "true");
  await filter("All").click();
  await expect(list.getByRole("button")).toHaveCount(3);
});
