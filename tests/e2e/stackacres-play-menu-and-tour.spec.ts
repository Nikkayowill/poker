import { expect, test, type APIRequestContext, type BrowserContext } from "@playwright/test";

/**
 * The StackAcres title screen (Play / Settings / Back to StackChips) and the
 * spotlight onboarding tour that fires the first time a profile reaches the
 * farm world.
 */

const ADMIN_SECRET = "playwright-admin-secret";

async function admitFarmer(context: BrowserContext, admin: APIRequestContext, gold: number) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };

  const granted = await admin.post("/api/admin/stackacres-access", {
    data: { profileId: profile.id, allowed: true },
  });
  expect(granted.ok()).toBe(true);

  const delta = gold - profile.goldBalance;
  if (delta !== 0) {
    const topped = await admin.post("/api/admin/gold/adjust", {
      data: { profileId: profile.id, delta },
    });
    expect(topped.ok()).toBe(true);
  }
  return profile.id;
}

test("the title screen offers Play, Settings and Back to StackChips", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const unlocked = await adminContext.request.post("/api/admin/session", {
      data: { secret: ADMIN_SECRET },
    });
    expect(unlocked.ok()).toBe(true);
    await admitFarmer(farmerContext, adminContext.request, 10_000);

    const page = await farmerContext.newPage();
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      HTMLMediaElement.prototype.pause = () => {};
      try {
        window.localStorage.setItem("sa-ray-welcomed", "1");
      } catch {
        // Blocked storage: not what this test is checking.
      }
    });
    await page.goto("/games/stackacres");

    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Back to StackChips", exact: true })).toBeVisible();

    // Settings opens over the title screen; the farm hasn't booted.
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const settingsDialog = page.getByRole("dialog", { name: "Settings" });
    await expect(settingsDialog).toBeVisible();
    expect(page.url()).toContain("/games/stackacres");
    expect(await page.evaluate(() => "__stackacres" in window)).toBe(false);
    const soundRow = settingsDialog.getByRole("button", { name: /Sound/ });
    const before = await soundRow.textContent();
    await soundRow.click();
    await expect(soundRow).not.toHaveText(before ?? "");

    // The player profile moved into Settings. Enabled once the background
    // profile fetch resolves.
    const profileRow = settingsDialog.getByRole("button", { name: /Player profile/ });
    await expect(profileRow).toBeEnabled({ timeout: 15_000 });
    await profileRow.click();
    const profileDialog = page.getByRole("dialog", { name: "Edit player details" });
    await expect(profileDialog).toBeVisible();
    await profileDialog.getByLabel("Close profile editor").click();
    await expect(profileDialog).toBeHidden();

    // Credits names the artists and links the full list.
    await page.getByRole("button", { name: "Credits", exact: true }).click();
    const credits = page.getByRole("dialog", { name: "Credits" });
    await expect(credits).toBeVisible();
    await expect(credits.getByRole("link", { name: /Every credit/ })).toHaveAttribute("href", "/credits");
    await credits.getByLabel("Close credits").click();
    await expect(credits).toBeHidden();

    await page.getByRole("dialog", { name: "Settings" }).getByLabel("Close settings").click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();

    // Play enters the farm.
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("button", { name: "Open farm save 1" }).click();
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("landscape title keeps the controls on the right and the lake visible through loading and retry", async ({ browser }) => {
  const admin = await browser.newContext();
  const farmer = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  try {
    const unlocked = await admin.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } });
    expect(unlocked.ok()).toBe(true);
    await admitFarmer(farmer, admin.request, 10_000);

    const page = await farmer.newPage();
    let failLoad = true;
    let resume!: () => void;
    let pending = new Promise<void>(resolve => { resume = resolve; });
    await page.route("**/api/stackacres", async route => {
      await pending;
      if (failLoad) await route.fulfill({ status: 503 });
      else await route.continue();
    });
    await page.goto("/games/stackacres");
    const logo = page.locator(".sa-play-logo");
    await expect(logo).toHaveAttribute("src", "/brand/stackacres/wordmark.png");
    const menu = page.getByRole("navigation", { name: "StackAcres" });
    await expect(menu.getByRole("button")).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[844, 390], [568, 320], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const mark = await logo.boundingBox();
      expect(Math.abs(mark!.x + mark!.width / 2 - width / 2)).toBeLessThan(1);
      for (const button of await menu.getByRole("button").all()) {
        const box = await button.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.x).toBeGreaterThan(width / 2);
        expect(box!.y).toBeGreaterThan(mark!.y + mark!.height);
        expect(box!.x + box!.width).toBeLessThan(width);
        expect(box!.y + box!.height).toBeLessThan(height);
        expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      }
    }

    await page.setViewportSize({ width: 844, height: 390 });
    const play = menu.getByRole("button", { name: "Play" });
    const sheen = () => play.evaluate(button => getComputedStyle(button, "::before").animationName);
    expect(await sheen()).toBe("sa-play-sheen");
    const lake = page.locator(".sa-title-lake");
    const frame = () => lake.evaluate((element: HTMLCanvasElement) => element.toDataURL());
    const first = await frame();
    await expect.poll(frame).not.toBe(first);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(sheen).toBe("none");
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const still = await frame();
    await page.waitForTimeout(250);
    expect(await frame()).toBe(still);

    await play.tap();
    // The farm is only read once a save is picked, and the save's card says so while it is.
    const save = page.getByRole("button", { name: "Open farm save 1" });
    await save.tap();
    await expect(save).toContainText("Opening farm");
    resume();
    // A failed first read lands on the farm's loading screen with a retry.
    const loading = page.locator(".sa-field .sa-loading");
    await expect(loading.getByRole("alert")).toBeVisible();
    await expect(loading.locator(".sa-play-logo")).toHaveAttribute("src", "/brand/stackacres/wordmark.png");
    await expect(loading.locator(".sa-title-lake")).toBeVisible();
    failLoad = false;
    pending = new Promise<void>(resolve => { resume = resolve; });
    await loading.getByRole("button", { name: "Try again" }).tap();
    await expect(loading.getByRole("status")).toContainText("Loading");
    expect(await loading.locator(".sa-loading-track").evaluate(el => getComputedStyle(el, "::before").animationName)).toBe("none");
    resume();
    await expect(loading).toBeHidden({ timeout: 60_000 });
  } finally {
    await farmer.close();
    await admin.close();
  }
});

test("Back to StackChips goes back to the arcade", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const unlocked = await adminContext.request.post("/api/admin/session", {
      data: { secret: ADMIN_SECRET },
    });
    expect(unlocked.ok()).toBe(true);
    await admitFarmer(farmerContext, adminContext.request, 10_000);

    const page = await farmerContext.newPage();
    await page.goto("/games/stackacres");
    await page.getByRole("button", { name: "Back to StackChips", exact: true }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/games/stackacres"), { timeout: 30_000 });
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("a first-time profile gets the spotlight tour over the tool belt, the world and Gold", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const unlocked = await adminContext.request.post("/api/admin/session", {
      data: { secret: ADMIN_SECRET },
    });
    expect(unlocked.ok()).toBe(true);
    await admitFarmer(farmerContext, adminContext.request, 10_000);

    const page = await farmerContext.newPage();
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      HTMLMediaElement.prototype.pause = () => {};
      try {
        window.localStorage.setItem("sa-ray-welcomed", "1");
      } catch {
        // Not what this test is checking; the tour is server-side.
      }
    });
    await page.goto("/games/stackacres");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("button", { name: "Open farm save 1" }).click();
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });

    // driver.js's popover carries this class regardless of which step is live.
    const popover = page.locator(".driver-popover");
    await expect(popover).toBeVisible({ timeout: 15_000 });
    await expect(popover).toContainText("Use button and kit key");

    await popover.getByRole("button", { name: /next/i }).click();
    await expect(popover).toContainText("Tap to work the land");

    await popover.getByRole("button", { name: /next/i }).click();
    await expect(popover).toContainText("shared balance");

    // Finishing marks it done server-side, so a reload never shows it again.
    await popover.getByRole("button", { name: /done/i }).click();
    await expect(popover).toBeHidden();

    const profile = await (await page.request.get("/api/profile")).json();
    expect(profile.profile.onboardingTourCompletedAt).not.toBeNull();
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
