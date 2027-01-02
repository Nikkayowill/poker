import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { admitGuest, setGold, standAt, worldPoint } from "./farm";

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

test("a wardrobe load failure leaves the mirror usable for retry", async ({ page }) => {
  await page.route("**/api/stackacres/wardrobe", route => route.abort(), { times: 1 });
  await openFarm(page, 1);
  const sheet = await openMirror(page);
  await expect(sheet.getByRole("alert")).toContainText("Couldn’t load");
  await sheet.getByRole("button", { name: "Retry" }).click();
  await expect(sheet.getByRole("tab", { name: "Clothing" })).toBeVisible();
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toBeHidden();
});

test("Escape keeps nothing, and a save beaten by another farm shows the confirmed clothes", async ({ context, page }) => {
  test.setTimeout(180_000);
  await openFarm(page, 1);
  const one = await saveHeader(context, 1);
  const before = await confirmed(context, one);

  let sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Appearance" }).click();
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await sheet.getByRole("radio", { name: "Cowlick" }).click();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  expect((await confirmed(context, one)).wardrobe.look).toEqual(before.wardrobe.look);

  sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Appearance" }).click();
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await expect(sheet.getByRole("radio", { name: "Cowlick" })).not.toBeChecked();
  await expect(sheet.getByRole("button", { name: "Apply changes" })).toBeDisabled();
  await sheet.getByRole("radio", { name: "Cowlick" }).click();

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

  await sheet.getByRole("button", { name: "Apply changes" }).click();
  await expect(sheet.getByRole("alert")).toContainText("Showing the latest");
  await expect(sheet.getByRole("radio", { name: "Cowlick" })).not.toBeChecked();
  await expect(sheet.getByRole("button", { name: "Apply changes" })).toBeDisabled();
  await sheet.getByRole("tab", { name: "Clothing" }).click();
  await expect(sheet.getByRole("button", { name: "Red", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Change farm: the second save opens on what was confirmed, not on the abandoned try-on.
  await openFarm(page, 2);
  sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Clothing" }).click();
  await expect(sheet.getByRole("button", { name: "Red", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("tab", { name: "Appearance" }).click();
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await expect(sheet.getByRole("radio", { name: "Cowlick" })).not.toBeChecked();
});

test("trying a saved outfit is not wearing it, and one tap or a double tap never removes it", async ({ context, page }) => {
  test.setTimeout(180_000);
  await openFarm(page, 1);
  const one = await saveHeader(context, 1);
  const before = await confirmed(context, one);
  const look = before.wardrobe.look;
  const saved = await context.request.post("/api/stackacres/wardrobe", {
    headers: one,
    data: {
      action: "save-outfit",
      slot: 0,
      expectedRevision: before.revision,
      look: { ...look, picks: { ...look.picks, outfit: { ...look.picks.outfit, colour: "cloth-red" } } },
    },
  });
  expect(saved.ok()).toBe(true);
  await openFarm(page, 1);

  let sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Saved" }).click();
  const slot = sheet.getByRole("listitem").filter({ hasText: "Outfit 1" });
  await slot.getByRole("button", { name: "Try on" }).click();
  await expect(sheet.getByRole("button", { name: "Apply changes" })).toBeEnabled();
  await page.keyboard.press("Escape");
  expect((await confirmed(context, one)).wardrobe.look).toEqual(look);

  sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Saved" }).click();
  const again = sheet.getByRole("listitem").filter({ hasText: "Outfit 1" });
  await again.getByRole("button", { name: "Save this look here" }).dblclick();
  await expect(again.getByRole("button", { name: "Tap again to replace" })).toBeVisible();
  await again.getByRole("button", { name: "Clear" }).dblclick();
  await expect(again.getByRole("button", { name: "Tap again to clear" })).toBeVisible();
  const outfits = async () =>
    ((await (await context.request.get("/api/stackacres/wardrobe", { headers: one })).json()) as {
      wardrobe: { outfits: ({ picks: { outfit: { colour: string } } } | null)[] };
    }).wardrobe.outfits;
  expect((await outfits())[0]?.picks.outfit.colour).toBe("cloth-red");

  await page.waitForTimeout(500);
  await again.getByRole("button", { name: "Tap again to clear" }).click();
  await expect(again.getByText("Empty")).toBeVisible();
});

test("a double tap on Buy spends nothing, and a second tap does", async ({ context, page }) => {
  test.setTimeout(150_000);
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string; goldBalance: number } };
  await setGold(context.request, profile, 20_000);
  await openFarm(page, 1);
  const one = await saveHeader(context, 1);
  const owned = async () =>
    ((await (await context.request.get("/api/stackacres/wardrobe", { headers: one })).json()) as { owned: string[] }).owned;
  const sheet = await openMirror(page);
  await sheet.getByRole("tab", { name: "Accessories" }).click();
  await sheet.getByRole("tab", { name: "Hat" }).click();
  await sheet.getByRole("radio", { name: /Cavalier hat/ }).click();
  await sheet.getByRole("button", { name: /^Buy/ }).dblclick();
  await page.waitForTimeout(800);
  expect(await owned()).not.toContain("farmer:hat-bamboo-hat");
  await sheet.getByRole("button", { name: /Tap again to pay/ }).click();
  await expect.poll(owned).toContain("farmer:hat-bamboo-hat");
});

for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
  test.describe(`touch at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true });

    test("closing a try-on without saving keeps the confirmed clothes", async ({ page }, info) => {
      test.setTimeout(150_000);
      await openFarm(page, 1);
      let sheet = await openMirror(page, true);
      await sheet.getByRole("tab", { name: "Accessories" }).tap();
      await sheet.getByRole("tab", { name: "Hat" }).tap();
      await sheet.getByRole("radio", { name: /Cavalier hat/ }).tap();
      await expect(sheet.getByRole("button", { name: "Apply changes" })).toBeDisabled();
      await expect(sheet.getByRole("button", { name: "Needs 5,000 Gold" })).toBeInViewport({ ratio: 0.9 });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: info.outputPath("try-on.png") });
      // Away from the Hat tab the sheet still says why it cannot be kept, and nothing covers the turn arrows.
      await sheet.getByRole("tab", { name: "Appearance" }).tap();
      await sheet.getByRole("tab", { name: "Face" }).tap();
      await expect(sheet.getByText(/take off the Cavalier hat to keep this look/)).toBeVisible();
      for (const name of ["Turn left", "Turn right"]) await sheet.getByRole("button", { name }).tap({ trial: true });
      const footer = (await sheet.locator(".sa-wardrobe-foot").boundingBox())!;
      for (const part of [".sa-wardrobe-turn", ".sa-wardrobe-panel"]) {
        const box = (await sheet.locator(part).boundingBox())!;
        expect(box.y + box.height, `${part} clears the footer`).toBeLessThanOrEqual(footer.y + 1);
      }
      await page.screenshot({ path: info.outputPath("hint.png") });
      await sheet.getByRole("tab", { name: "Saved" }).tap();
      await page.screenshot({ path: info.outputPath("outfits.png") });
      await sheet.getByRole("button", { name: "Close" }).tap();
      await expect(sheet).toBeHidden();

      sheet = await openMirror(page, true);
      await sheet.getByRole("tab", { name: "Accessories" }).tap();
      await sheet.getByRole("tab", { name: "Hat" }).tap();
      await expect(sheet.getByRole("radio", { name: /Cavalier hat/ })).not.toBeChecked();
      await expect(sheet.getByText(/Trying it on is free/)).toHaveCount(0);
      await expect(sheet.getByRole("button", { name: "Apply changes" })).toBeDisabled();
    });
  });
}

test.describe("first visit at 568x320", () => {
  test.use({ viewport: { width: 568, height: 320 }, hasTouch: true });

  test("a failed save leaves the arrows, Skip and Start all reachable", async ({ page }, info) => {
    test.setTimeout(150_000);
    await page.route("**/api/stackacres/wardrobe", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
    await page.goto("/games/stackacres?farmer=1");
    await page.locator(".sa-play-go").click({ timeout: 30_000 });
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).click({ timeout: 30_000 });
    const sheet = page.getByRole("dialog", { name: "Make your farmer" });
    await expect(sheet).toBeVisible({ timeout: 30_000 });
    await sheet.getByRole("tab", { name: "Appearance" }).tap();
    await sheet.getByRole("tab", { name: "Hair" }).tap();
    await sheet.getByRole("radio", { name: "Cowlick" }).tap();
    await sheet.getByRole("button", { name: "Start farming" }).tap();
    await expect(sheet.getByRole("alert")).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: info.outputPath("first.png") });
    for (const name of ["Turn left", "Turn right", "Undo changes", "Skip for now", "Start farming"]) {
      const button = sheet.getByRole("button", { name });
      await expect(button).toBeInViewport({ ratio: 1 });
      await button.tap({ trial: true });
    }
    await sheet.getByRole("button", { name: "Skip for now" }).tap();
    await expect(sheet).toBeHidden();
  });
});
