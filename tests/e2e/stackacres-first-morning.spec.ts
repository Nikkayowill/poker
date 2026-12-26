import { expect, test } from "./fixtures";
import { enterFarm, grantAccess, unlockAdmin } from "./farm";

test.use({ viewport: { width: 932, height: 430 } });

test("a new farm opens in the morning, whatever time it is when the player arrives", async ({ context, page }) => {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await enterFarm(page);

  // 6 AM at the first open. The label moves every few seconds, so allow the boot to take it a little past.
  await expect(page.locator(".sa-clock")).toHaveText(/^\s*[67]:\d0 AM/);

  const view = (await (await page.request.get("/api/stackacres")).json()) as { clock: { fresh: boolean } };
  expect(view.clock.fresh).toBe(false);
});
