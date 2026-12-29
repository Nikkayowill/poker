import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { admitGuest, enterFarm, grantAccess, grassRun, setGold, unlockAdmin } from "./farm";
import { FIRST_DAYS_ITEMS, firstDaysStorageKey } from "@/lib/stackacres/first-days";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";

test.use({ viewport: { width: 932, height: 430 } });

async function plantOneCrop(context: BrowserContext) {
  const act = (data: Record<string, unknown>) => context.request.post("/api/stackacres/actions", { data });
  expect((await act({ action: "buy-seed", crop: "carrot", quantity: 1 })).ok()).toBe(true);
  expect((await act({ action: "begin-day" })).ok()).toBe(true);
  const [grass] = grassRun(1);
  const bed = mapToSoilTile(grass!.tx, grass!.ty);
  expect((await act({ action: "place-soil-tile", ...bed })).ok()).toBe(true);
  expect((await act({ action: "stock", stock: "carrot", ...bed })).ok()).toBe(true);
  const farm = (await (await context.request.get("/api/stackacres")).json()) as { units: { id: string }[] };
  expect((await act({ action: "water", unitId: farm.units[0].id })).ok()).toBe(true);
}

async function openStackAcres(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as {
    profile: { id: string; goldBalance: number };
  };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await setGold(context.request, profile, 20_000);
  await plantOneCrop(context);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await enterFarm(page);
  await page.waitForTimeout(1500);
}

async function openMore(page: Page) {
  await page.getByRole("button", { name: "More" }).click();
}

test("the farm menu opens on Farm with a tip and no assigned milestone", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);

  const sheet = page.getByRole("dialog", { name: "Farm menu" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("tabpanel", { name: "Farm" })).toBeVisible();
  await expect(sheet.getByText("Ray’s tip")).toBeVisible();
  await expect(sheet).not.toContainText(/chapter|next step/i);
  await expect(sheet.locator(".sa-journal-now-line")).toContainText(/Feed Grinder.*Wood/);
});

test("a completed list opens the flour guide on a small screen with no flour in the barn", async ({ context, page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const id = await admitGuest(context);
  expect((await context.request.post("/api/stackacres/actions", { data: { action: "claim-starter-seeds" } })).ok()).toBe(true);
  const { slots } = await (await context.request.get("/api/stackacres/save-slots")).json();
  const save = `1:${slots.find((slot: { slot: number }) => slot.slot === 1).generation}`;
  const checklist = { save, hidden: false, done: FIRST_DAYS_ITEMS.map((item) => item.id) };
  await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
    key: firstDaysStorageKey(id), value: JSON.stringify(checklist),
  });
  await enterFarm(page);
  await openMore(page);
  const sheet = page.getByRole("dialog", { name: "Farm menu" });
  const link = sheet.getByRole("button", { name: "Flour guide" });
  await expect(link).toBeInViewport({ ratio: 1 });
  await link.click();
  await expect(sheet.getByRole("tab", { name: "Items" })).toBeFocused();
  await expect(sheet.getByText("You have 0")).toBeVisible();
  await expect(sheet.getByText(/Feed Grinder in the Workshop.*Oven in the House/)).toBeInViewport({ ratio: 1 });
  await sheet.getByRole("button", { name: "Back to items" }).click();
  await sheet.getByRole("tab", { name: "Farm" }).click();
  await sheet.getByText("First days checklist").click();
  await sheet.getByRole("button", { name: "Put the list away" }).click();
  await expect(link).toHaveCount(0);
  await sheet.getByRole("button", { name: "Show the first-days list" }).click();
  await expect(link).toBeVisible();
});

test("the sheet says what filled up while the player was away", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);
  const sheet = page.getByRole("dialog", { name: "Farm menu" });
  await expect(sheet).toBeVisible();

  const waiting = sheet.locator(".sa-journal-waiting > li");
  await expect(waiting.filter({ hasText: "The bushes" })).toContainText(/(\d+) of \1 ripe/);
  await expect(waiting.filter({ hasText: "The Mine" })).toHaveCount(0);
});

test("the sheet shows both tracks: the buildings and the reach", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);
  const sheet = page.getByRole("dialog", { name: "Farm menu" });
  await expect(sheet).toBeVisible();

  await sheet.getByRole("tab", { name: "Progress" }).click();
  for (const title of ["Bread", "Stew", "Fresh Greens", "Feed the Herd"]) {
    await expect(sheet.getByRole("heading", { name: title })).toBeVisible();
  }
  await sheet.getByRole("heading", { name: "Bread" }).click();
  const mill = sheet.locator(".sa-goals-list > li").first().locator("ul > li").first();
  await expect(mill).toContainText("in the Workshop");
  await expect(mill).toContainText("0 / 15 Wood");
  await expect(mill).toContainText("Chop the trees by the workshop and the house");
  await expect(mill).toContainText("Opens Corn and Green Bean seeds");

  await expect(sheet).toContainText("Standing 1 of 6");
  for (const flag of [
    "Dig a bed on cleared land beyond the Homestead yard",
    "Earn Influence from a Farm Board job or a Supply Board delivery",
    "Rent or buy a Sheep",
    "Raise the Greenhouse",
    "Rent or buy a Cow",
  ]) {
    await expect(sheet.locator(".sa-journal-reach")).toContainText(flag);
  }
  await expect(sheet.locator(".sa-journal-reach")).not.toContainText("Brings");
  await expect(sheet.locator(".sa-journal-reach")).toContainText("300 Gold + 15 Wood + 5 Stone");
  await expect(sheet.locator(".sa-journal-reach")).toContainText("170 Gold");
  await expect(sheet.locator(".sa-journal-reach")).not.toContainText("Not open yet");
});

test("farm menu and milestones stay navigable on landscape phones and desktop", async ({ context, page }) => {
  await openStackAcres(context, page);
  for (const [width, height] of [[667, 375], [844, 390], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".sa-energy strong")).toHaveText(/^\d+%$/);
    await openMore(page);
    const sheet = page.getByRole("dialog", { name: "Farm menu" });
    await expect(sheet.getByRole("tab", { name: "Farm" })).toHaveAttribute("aria-selected", "true");
    await expect(sheet.getByRole("tablist")).toHaveAttribute("aria-orientation", "vertical");
    await expect(sheet.getByRole("tab", { name: "Settings" })).toBeInViewport({ ratio: 1 });
    await expect(sheet.getByTestId("first-days")).toBeVisible();
    for (const name of ["Board", "Items", "Progress", "Settings", "Farm"]) {
      await sheet.getByRole("tab", { name }).click();
      const panel = sheet.getByRole("tabpanel");
      await expect(panel).toHaveAccessibleName(new RegExp(name));
      expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await expect(sheet.getByRole("button", { name: "Close" })).toBeInViewport();
    }
    await sheet.getByRole("tab", { name: "Settings" }).click();
    const music = sheet.getByRole("button", { name: /^Farm music/ });
    const before = await music.textContent();
    await music.click();
    await expect(music).not.toHaveText(before ?? "");
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
  }
});

test("Home asks before leaving the farm", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);
  await page.getByRole("button", { name: "Return to home screen" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Leave the farm?" });
  await confirm.getByRole("button", { name: "Stay on the farm" }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toHaveCount(0);
  await openMore(page);
  await page.getByRole("button", { name: "Return to home screen" }).click();
  await confirm.getByRole("button", { name: "Go to the home screen" }).click();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
});
