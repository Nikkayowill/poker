import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { admitGuest, standAt, worldPoint } from "./farm";

const MIRROR = { x: 296, y: 32 };

async function openFarm(page: Page, slot: 1 | 2) {
  await page.goto("/games/stackacres");
  await page.locator(".sa-play-go").click({ timeout: 30_000 });
  await page
    .getByRole("button", { name: new RegExp(`Open farm save ${slot}|Start a new farm in save slot ${slot}`) })
    .click({ timeout: 30_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

async function openMirror(page: Page, touch = false) {
  await standAt(page, "farmhouse", { x: 284, y: 150 });
  const at = await worldPoint(page, MIRROR);
  if (touch) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  const sheet = page.getByRole("dialog", { name: "Wardrobe" });
  await expect(sheet).toBeVisible({ timeout: 10_000 });
  return sheet;
}

async function saveHeader(context: BrowserContext, slot: 1 | 2) {
  const response = await context.request.get("/api/stackacres/save-slots");
  const { slots } = (await response.json()) as { slots: { slot: number; generation: string }[] };
  return { "X-StackAcres-Save": `${slot}:${slots.find((save) => save.slot === slot)!.generation}` };
}

async function confirmed(context: BrowserContext, headers: Record<string, string>) {
  const response = await context.request.get("/api/stackacres/wardrobe", { headers });
  expect(response.ok()).toBe(true);
  return (await response.json()) as {
    revision: number;
    wardrobe: { look: { body: string; picks: Record<string, { item: string | null; colour: string | null }> } };
  };
}

test.beforeEach(async ({ context, page }) => {
  await admitGuest(context);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
});

test("Escape keeps nothing, and a save beaten by another farm shows the confirmed clothes", async ({ context, page }) => {
  test.setTimeout(180_000);
  await openFarm(page, 1);
  const one = await saveHeader(context, 1);
  const before = await confirmed(context, one);

  let sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await sheet.getByRole("radio", { name: "Tuft" }).click();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  expect((await confirmed(context, one)).wardrobe.look).toEqual(before.wardrobe.look);

  sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await expect(sheet.getByRole("radio", { name: "Tuft" })).not.toBeChecked();
  await expect(sheet.getByRole("button", { name: "Wear this" })).toBeDisabled();
  await sheet.getByRole("radio", { name: "Tuft" }).click();

  // The same player on a second farm saves different clothes while this sheet is open.
  const created = await context.request.get("/api/stackacres/save-slots");
  const second = ((await created.json()) as { slots: { slot: number; generation: string }[] }).slots.find((save) => save.slot === 2)!;
  expect(
    (await context.request.post("/api/stackacres/save-slots/select", { data: { slot: 2, generation: second.generation, name: "Second" } })).ok(),
  ).toBe(true);
  const two = await saveHeader(context, 2);
  const theirs = await confirmed(context, two);
  const look = theirs.wardrobe.look;
  const saved = await context.request.post("/api/stackacres/wardrobe", {
    headers: two,
    data: {
      action: "save-look",
      expectedRevision: theirs.revision,
      look: { ...look, picks: { ...look.picks, outfit: { ...look.picks.outfit, colour: "cloth-red" } } },
    },
  });
  expect(saved.ok()).toBe(true);

  await sheet.getByRole("button", { name: "Wear this" }).click();
  await expect(sheet.getByRole("alert")).toContainText("Showing the latest");
  await expect(sheet.getByRole("radio", { name: "Tuft" })).not.toBeChecked();
  await expect(sheet.getByRole("button", { name: "Wear this" })).toBeDisabled();
  await sheet.getByRole("tab", { name: "Clothes" }).click();
  await expect(sheet.getByRole("radio", { name: "Red", exact: true })).toBeChecked();

  // Change farm: the second save opens on what was confirmed, not on the abandoned try-on.
  await openFarm(page, 2);
  sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Clothes" }).click();
  await expect(sheet.getByRole("radio", { name: "Red", exact: true })).toBeChecked();
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await expect(sheet.getByRole("radio", { name: "Tuft" })).not.toBeChecked();
});

for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
  test.describe(`touch at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true });

    test("closing a try-on without saving keeps the confirmed clothes", async ({ page }, info) => {
      test.setTimeout(150_000);
      await openFarm(page, 1);
      let sheet = await openMirror(page, true);
      await sheet.getByRole("tab", { name: "Hat" }).tap();
      await sheet.getByRole("radio", { name: /Wide hat/ }).tap();
      await expect(sheet.getByRole("button", { name: "Wear this" })).toBeDisabled();
      await page.screenshot({ path: info.outputPath("try-on.png") });
      await sheet.getByRole("button", { name: "Close" }).tap();
      await expect(sheet).toBeHidden();

      sheet = await openMirror(page, true);
      await sheet.getByRole("tab", { name: "Hat" }).tap();
      await expect(sheet.getByRole("radio", { name: /Wide hat/ })).not.toBeChecked();
      await expect(sheet.getByText(/Trying it on is free/)).toHaveCount(0);
      await expect(sheet.getByRole("button", { name: "Wear this" })).toBeDisabled();
    });
  });
}
