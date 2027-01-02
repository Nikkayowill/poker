import { expect, test } from "@playwright/test";
import { admitWithGold, enterFarm, pickSaveOne, unlockAdmin } from "./farm";

test("the title screen offers Play, Settings and Back to StackChips", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await unlockAdmin(adminContext.request);
    await admitWithGold(farmerContext, adminContext.request, 10_000);

    const page = await farmerContext.newPage();
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      HTMLMediaElement.prototype.pause = () => {};
      try {
        window.localStorage.setItem("sa-ray-welcomed", "1");
      } catch {
      }
    });
    await page.goto("/games/stackacres");

    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Back to StackChips", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const settingsDialog = page.getByRole("dialog", { name: "Settings" });
    await expect(settingsDialog).toBeVisible();
    expect(page.url()).toContain("/games/stackacres");
    expect(await page.evaluate(() => "__stackacres" in window)).toBe(false);
    const soundRow = settingsDialog.getByRole("button", { name: /Sound/ });
    const before = await soundRow.textContent();
    await soundRow.click();
    await expect(soundRow).not.toHaveText(before ?? "");

    const profileRow = settingsDialog.getByRole("button", { name: /Player profile/ });
    await expect(profileRow).toBeEnabled({ timeout: 15_000 });
    await profileRow.click();
    const profileDialog = page.getByRole("dialog", { name: "Edit player details" });
    await expect(profileDialog).toBeVisible();
    await profileDialog.getByLabel("Close profile editor").click();
    await expect(profileDialog).toBeHidden();

    await page.getByRole("button", { name: "Credits", exact: true }).click();
    const credits = page.getByRole("dialog", { name: "Credits" });
    await expect(credits).toBeVisible();
    await expect(credits.getByRole("link", { name: /Every credit/ })).toHaveAttribute("href", "/credits");
    await credits.getByLabel("Close credits").click();
    await expect(credits).toBeHidden();

    await page.getByRole("dialog", { name: "Settings" }).getByLabel("Close settings").click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();

    await pickSaveOne(page);
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("landscape title centres the controls under the logo and keeps the farm visible through loading and retry", async ({ browser }) => {
  const admin = await browser.newContext();
  const farmer = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  try {
    await unlockAdmin(admin.request);
    await admitWithGold(farmer, admin.request, 10_000);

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
    const counter = menu.locator(".sa-beta-spots");
    await expect(counter).toBeVisible();
    const play = menu.getByRole("button", { name: "Play" });
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[844, 390], [568, 320], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const mark = await logo.boundingBox();
      const centre = mark!.x + mark!.width / 2;
      expect(Math.abs(centre - width / 2)).toBeLessThan(1);
      for (const element of [menu, counter, play]) {
        const box = await element.boundingBox();
        expect(Math.abs(box!.x + box!.width / 2 - centre)).toBeLessThan(1);
      }
      const controls = await menu.boundingBox();
      const footer = await page.locator(".sa-site-legal").boundingBox();
      expect(controls!.y + controls!.height).toBeLessThan(footer!.y);
      for (const button of await menu.getByRole("button").all()) {
        const box = await button.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.x).toBeGreaterThan(0);
        expect(box!.y).toBeGreaterThan(mark!.y + mark!.height);
        expect(box!.x + box!.width).toBeLessThan(width);
        expect(box!.y + box!.height).toBeLessThan(height);
        expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      }
    }

    await page.setViewportSize({ width: 844, height: 390 });
    const backdrop = /homestead-shore\.webp/;
    await expect(page.locator(".sa-play-screen")).toHaveCSS("background-image", backdrop);
    await expect(page.locator(".sa-play-screen canvas")).toHaveCount(0);
    expect(await play.evaluate(button => getComputedStyle(button, "::before").animationName)).toBe("none");
    await page.emulateMedia({ reducedMotion: "reduce" });

    await play.tap();
    const save = page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ });
    await save.tap();
    await expect(save).toContainText("Opening farm");
    resume();
    const loading = page.locator(".sa-field .sa-loading");
    await expect(loading.getByRole("alert")).toBeVisible();
    await expect(loading.locator(".sa-play-logo")).toHaveAttribute("src", "/brand/stackacres/wordmark.png");
    await expect(loading).toHaveCSS("background-image", backdrop);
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
    await unlockAdmin(adminContext.request);
    await admitWithGold(farmerContext, adminContext.request, 10_000);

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
    await unlockAdmin(adminContext.request);
    await admitWithGold(farmerContext, adminContext.request, 10_000);

    const page = await farmerContext.newPage();
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      HTMLMediaElement.prototype.pause = () => {};
      try {
        window.localStorage.setItem("sa-ray-welcomed", "1");
      } catch {
      }
    });
    await enterFarm(page);

    const popover = page.locator(".driver-popover");
    await expect(popover).toBeVisible({ timeout: 15_000 });
    await expect(popover).toContainText("Getting around");

    await popover.getByRole("button", { name: /next/i }).click();
    await expect(popover).toContainText("Your kit");

    await popover.getByRole("button", { name: /next/i }).click();
    await expect(popover).toContainText("one purse");

    await popover.getByRole("button", { name: /done/i }).click();
    await expect(popover).toBeHidden();

    await expect.poll(async () => (await (await page.request.get("/api/profile")).json()).profile.onboardingTourCompletedAt).toBeTruthy();
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("dismissing the tour during the opening highlight records the visit", async ({ context, page }) => {
  await unlockAdmin(context.request);
  await admitWithGold(context, context.request, 10_000);
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const close = document.querySelector<HTMLButtonElement>(".driver-popover-close-btn");
      if (!close) return;
      observer.disconnect();
      close.click();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await enterFarm(page);
  await expect.poll(async () => (await (await page.request.get("/api/profile")).json()).profile.onboardingTourCompletedAt).toBeTruthy();
  await expect(page.locator(".driver-popover")).toHaveCount(0);
});
