import { STACKACRES_FREE } from "@/lib/stackacres/free-access";
import { STACKACRES_COOKIE_NOTICE } from "@/lib/stackacres/site";
import { expect, test } from "./fixtures";
import { admitGuest, unlockAdmin } from "./farm";

test("shows the cookie disclosure before a player has farm access and remembers acknowledgement", async ({ browser, context, page }) => {
  await unlockAdmin(context.request);
  const launch = (free: boolean) => context.request.post("/api/admin/stackacres-launch", { data: { free } });
  expect((await launch(false)).ok()).toBe(true);
  try {
    await page.goto("/games/stackacres");
    const banner = page.getByRole("region", { name: "Cookies on StackAcres" });
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/legal/privacy");
    expect((await context.cookies()).some(({ name }) => name === STACKACRES_COOKIE_NOTICE)).toBe(false);

    await banner.getByRole("button", { name: "Continue with essential cookies" }).click();
    await expect(banner).toHaveCount(0);

    const acknowledgement = (await context.cookies()).filter(({ name }) => name === STACKACRES_COOKIE_NOTICE);
    expect(acknowledgement).toEqual([
      expect.objectContaining({ name: STACKACRES_COOKIE_NOTICE, value: "1", sameSite: "Lax" }),
    ]);

    const returning = await browser.newContext({ storageState: { cookies: acknowledgement, origins: [] } });
    try {
      const nextPage = await returning.newPage();
      await nextPage.goto("/games/stackacres");
      await expect(nextPage.getByText("StackAcres is not open yet.", { exact: false })).toBeVisible();
      await expect(nextPage.getByRole("region", { name: "Cookies on StackAcres" })).toHaveCount(0);
    } finally {
      await returning.close();
    }
  } finally {
    await launch(STACKACRES_FREE);
  }
});

test.describe("short landscape browser", () => {
  test.use({ viewport: { width: 568, height: 320 }, isMobile: true, hasTouch: true });

  test("keeps the notice action reachable and lets an admitted player open the save picker", async ({ context, page }) => {
    await admitGuest(context);
    await page.goto("/games/stackacres");
    const banner = page.getByRole("region", { name: "Cookies on StackAcres" });
    const acknowledge = banner.getByRole("button", { name: "Continue with essential cookies" });
    await expect(acknowledge).toBeInViewport({ ratio: 1 });
    await acknowledge.click();
    await expect(banner).toHaveCount(0);
    const title = page.getByRole("navigation", { name: "StackAcres", exact: true });
    await title.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ })).toBeVisible();
  });
});
