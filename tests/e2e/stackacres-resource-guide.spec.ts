import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { admitGuest, enterFarm, grantAccess, openSave, unlockAdmin } from "./farm";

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

test("an empty inventory keeps the guide optional and the category keys stay within Items", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const items = await openGuide(page);
  const inventory = items.getByRole("tab", { name: "Inventory" });
  await expect(items).toContainText("Your inventory is empty");
  await expect(items.locator(".sa-guide-item")).toHaveCount(0);
  await items.getByRole("button", { name: /^Show all \d+ items$/ }).click();
  await expect(items.getByRole("button", { name: "Stone, 0 held" })).toBeVisible();
  await items.getByRole("button", { name: "Only what I have" }).click();
  await expect(items).toContainText("Your inventory is empty");
  await inventory.press("ArrowRight");
  await expect(items.getByRole("tab", { name: "Lunch" })).toBeFocused();
  await expect(items.getByRole("tabpanel", { name: "Lunch" })).toContainText("General Store");
  await page.keyboard.press("ArrowRight");
  await expect(items.getByRole("tab", { name: "Fish" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(inventory).toBeFocused();
  await expect(items).toContainText("Your inventory is empty");
});
