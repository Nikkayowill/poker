import { expect, test } from "./fixtures";
import { admitGuest, tapCounter } from "./farm";
import { grant } from "./stackacres-api";

test.use({ hasTouch: true, isMobile: true, actionTimeout: 20_000 });

for (const size of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
  test(`the Workshop's message leaves Done in reach at ${size.width}x${size.height}`, async ({ context, page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.localStorage.setItem("sa-ray-welcomed", "1");
    });
    const id = await admitGuest(context);
    await grant(context, id, "wood", 60);
    await page.goto("/games/stackacres");
    // The site's own menu has a Play button too, hidden behind this screen.
    await page.locator(".sa-play-content").getByRole("button", { name: /play/i }).first().click();
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).click();
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
    await tapCounter(page, "workshop", "workshop");

    const sheet = page.getByRole("dialog", { name: "The Workshop" });
    const loom = sheet.getByRole("article").filter({ has: page.getByRole("heading", { name: "Loom", exact: true }) });
    await loom.getByRole("button", { name: /^Build/ }).click();
    const note = sheet.getByRole("status").filter({ hasText: "Loom built." });
    await expect(note).toBeVisible();
    await loom.getByRole("button").last().scrollIntoViewIfNeeded();
    await expect.poll(() => sheet.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

    const done = sheet.getByRole("button", { name: "Done", exact: true });
    const [said, key] = [(await note.boundingBox())!, (await done.boundingBox())!];
    expect(said.x + said.width).toBeLessThanOrEqual(key.x);
    await page.screenshot({ path: test.info().outputPath("workshop-message.png") });
    await done.click();
    await expect(sheet).toBeHidden();
  });
}
