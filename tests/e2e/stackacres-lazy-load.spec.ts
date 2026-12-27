import { expect, test, type APIRequestContext, type BrowserContext } from "./fixtures";
import { grantAccess, pickSaveOne, unlockAdmin } from "./farm";

test.use({ baseURL: process.env.LAZY_LOAD_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3107}` });

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const current = await context.request.post("/api/profile");
  expect(current.ok()).toBe(true);
  const { profile } = (await current.json()) as { profile: { id: string } };

  await grantAccess(admin, profile.id);
  return profile.id;
}

function isFarmAsset(url: string): boolean {
  return (
    (url.includes("/stackacres/") && !url.includes("/brand/stackacres/"))
    || url.includes("/stackacres-td/")
    || url.includes("/audio/stackacres/")
    || url.includes("/games/stackacres")
    || /phaser/i.test(url)
  );
}

test("the lobby does not fetch the farm until the tile is clicked", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const playerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await unlockAdmin(adminContext.request);

    const page = await playerContext.newPage();
    await page.goto("/");
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".hub-grid")).toBeVisible();
    await admitFarmer(playerContext, adminContext.request);

    const requested: string[] = [];
    playerContext.on("request", (request) => {
      const url = request.url();
      if (isFarmAsset(url)) requested.push(`${request.method()} ${new URL(url).pathname}`);
    });

    await page.reload();
    await expect(page.locator(".hub-grid")).toBeVisible();

    const tile = page.locator("a.hub-tile-stackacres");
    await expect(tile).toBeVisible();
    await tile.scrollIntoViewIfNeeded();

    await page.waitForTimeout(3000);

    expect(
      requested,
      `the lobby pulled farm assets before anyone asked for the farm:\n  ${requested.join("\n  ")}`,
    ).toEqual([]);

    await tile.click();
    await page.waitForURL("**/games/stackacres");
    await pickSaveOne(page);
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });

    const art = requested.filter((entry) => entry.includes("/stackacres-td/"));
    expect(art.length, `nothing was pulled down:\n  ${requested.join("\n  ")}`).toBeGreaterThan(0);
  } finally {
    await playerContext.close();
    await adminContext.close();
  }
});
