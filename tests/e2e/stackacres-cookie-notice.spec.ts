import { devices } from "@playwright/test";
import { expect, test } from "./fixtures";
import { admitGuest } from "./farm";

const DISCLOSURE = "Essential cookies keep you signed in.";

test("explains browser cookies before farm access without recording consent", async ({ context, page }) => {
  await page.goto("/games/stackacres");
  const notice = page.locator(".sa-site-legal .sa-cookie-notice");
  await expect(notice).toContainText(DISCLOSURE);
  await expect(notice.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/legal/privacy");
  await expect(notice.getByRole("button")).toHaveCount(0);
  expect((await context.cookies()).some(({ name }) => name === "stackacres_cookie_notice")).toBe(false);
});

test.describe("small phone", () => {
  test.use({ userAgent: devices["Pixel 7"].userAgent, viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("shows the disclosure upright and leaves Play reachable in landscape", async ({ context, page }) => {
    await admitGuest(context);
    await page.goto("/games/stackacres");
    await expect(page.locator(".sa-rotate-logo")).toHaveAttribute("src", "/brand/stackacres/wordmark.png");
    const uprightNotice = page.locator(".sa-rotate-card .sa-cookie-notice");
    await expect(uprightNotice).toContainText(DISCLOSURE);
    await expect(uprightNotice).toBeInViewport({ ratio: 1 });

    await page.setViewportSize({ width: 568, height: 320 });
    await expect(uprightNotice).toHaveCount(0);
    const titleNotice = page.locator(".sa-site-legal .sa-cookie-notice");
    await expect(titleNotice).toContainText(DISCLOSURE);
    await expect(titleNotice).toBeInViewport({ ratio: 1 });
    const title = page.getByRole("navigation", { name: "StackAcres", exact: true });
    await expect(title.locator(".sa-beta-spots")).toBeInViewport({ ratio: 1 });
    await title.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ })).toBeVisible();
  });
});
