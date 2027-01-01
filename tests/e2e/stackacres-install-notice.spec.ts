import { devices } from "@playwright/test";
import { expect, test } from "./fixtures";
import { admitGuest } from "./farm";

const NOTICE = "Best played full screen";
const COOKIE = "stackacres_install_seen";

const installAvailable = process.env.NEXT_PUBLIC_STACKACRES_INSTALL_AVAILABLE === "1";

test.describe("installation unavailable", () => {
  test.use({
    userAgent: `${devices["iPhone 13"].userAgent} Instagram`,
    viewport: { width: 390, height: 664 },
    isMobile: true,
    hasTouch: true,
  });
  test.skip(installAvailable, "This check requires the default launch configuration.");

  test("shows neither an install control nor an automatic guide", async ({ context, page }) => {
    await admitGuest(context);
    await page.goto("/games/stackacres");
    await expect(page.locator(".sa-rotate-card h1")).toBeVisible();
    await expect(page.getByRole("button", { name: /Add to Home Screen/ })).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Open this in Safari" })).toHaveCount(0);
    expect((await context.cookies()).some(({ name }) => name === COOKIE)).toBe(false);
  });
});

test.describe("installation enabled", () => {
  test.skip(!installAvailable, "Run with NEXT_PUBLIC_STACKACRES_INSTALL_AVAILABLE=1 to exercise the opt-in guide.");

  test.describe("iPhone browser", () => {
    test.use({ userAgent: devices["iPhone 13"].userAgent, viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

    test("opens the Safari guide from the rotate screen and remembers it on return", async ({ context, page }) => {
      await admitGuest(context);
      await page.goto("/games/stackacres");
      const rotate = page.locator(".sa-rotate");
      await expect(rotate.getByText(NOTICE)).toBeVisible();
      await rotate.getByRole("button", { name: /Add to Home Screen/ }).click();
      const guide = page.getByRole("dialog", { name: "Add StackAcres to your home screen" });
      await expect(guide.getByText(/Tap Share\.|Tap the Share button/)).toBeVisible();
      await guide.getByRole("button", { name: "Not now" }).click();

      expect(await context.cookies()).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: COOKIE, value: "1", sameSite: "Lax" }),
      ]));
      await page.evaluate(() => localStorage.removeItem("stackacres.homeScreenNudge"));
      await page.reload();
      await expect(rotate.getByRole("button", { name: "Add to Home Screen", exact: true })).toBeVisible();
      await expect(page.getByText(NOTICE)).toHaveCount(0);
    });

    test("hides the notice when opened from the installed icon", async ({ context, page }) => {
      await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
      await admitGuest(context);
      await page.goto("/games/stackacres");
      await expect(page.locator(".sa-rotate-card h1")).toBeVisible();
      await expect(page.getByRole("button", { name: /Add to Home Screen/ })).toHaveCount(0);
    });
  });

  test.describe("Android browser", () => {
    test.use({ userAgent: devices["Pixel 7"].userAgent, viewport: { width: 568, height: 320 }, isMobile: true, hasTouch: true });

    test("offers the notice on the title screen and leaves Play available after dismissal", async ({ context, page }) => {
      await admitGuest(context);
      await page.goto("/games/stackacres");
      const title = page.getByRole("navigation", { name: "StackAcres", exact: true });
      await expect(title.getByText(NOTICE)).toBeInViewport();
      await title.getByRole("button", { name: "Dismiss install notice" }).click();
      await expect(title.getByText(NOTICE)).toHaveCount(0);
      expect(await context.cookies()).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: COOKIE, value: "1" }),
      ]));
      await title.getByRole("button", { name: "Play", exact: true }).click();
      await expect(page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ })).toBeVisible();
    });
  });

  test.describe("in-app browser", () => {
    test.use({
      userAgent: `${devices["iPhone 13"].userAgent} Instagram`,
      viewport: { width: 390, height: 664 },
      isMobile: true,
      hasTouch: true,
    });

    test("remembers a dismissed automatic guide across browser sessions", async ({ browser, context, page }) => {
      await admitGuest(context);
      await page.goto("/games/stackacres");
      const guide = page.getByRole("dialog", { name: "Open this in Safari" });
      await guide.getByRole("button", { name: "Not now" }).click();

      const returned = await browser.newContext({
        storageState: { cookies: await context.cookies(), origins: [] },
        userAgent: `${devices["iPhone 13"].userAgent} Instagram`,
        viewport: { width: 390, height: 664 },
        isMobile: true,
        hasTouch: true,
      });
      try {
        const nextPage = await returned.newPage();
        await nextPage.goto("/games/stackacres");
        await expect(nextPage.locator(".sa-rotate").getByRole("button", { name: "Add to Home Screen", exact: true })).toBeVisible();
        await expect(nextPage.getByRole("dialog", { name: "Open this in Safari" })).toHaveCount(0);
      } finally {
        await returned.close();
      }
    });
  });
});

test("keeps the mobile install notice off the desktop title screen", async ({ context, page }) => {
  await admitGuest(context);
  await page.goto("/games/stackacres");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Add to Home Screen/ })).toHaveCount(0);
});
