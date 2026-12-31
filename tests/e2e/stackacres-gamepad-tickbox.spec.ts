import { expect, test, type Page } from "./fixtures";
import { grantAccess, pickSaveOne, unlockAdmin } from "./farm";

type Pad = Window & {
  __pad: { axes: number[] };
  __stackacres: { scene: { farmerPoint(): { x: number; y: number }; placeFarmer(area: string, at: { x: number; y: number }): void } };
};
const position = (page: Page) => page.evaluate(() => (window as unknown as Pad).__stackacres.scene.farmerPoint());

test("a focused tick box does not leave the controller dead", async ({ context, page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { profile } = await (await context.request.post("/api/profile")).json();
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await page.addInitScript(() => {
    localStorage.setItem("sa-ray-welcomed", "1");
    const pad = { axes: [0, 0, 0, 0] };
    (window as unknown as Pad).__pad = pad;
    navigator.getGamepads = () => [{ connected: true, mapping: "standard", id: "test", axes: pad.axes, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) } as unknown as Gamepad];
  });
  await page.goto("/games/stackacres");
  await pickSaveOne(page);
  await page.waitForFunction(() => !!(window as unknown as Pad).__stackacres);
  await expect(page.locator(".sa-play-screen")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Pad).__stackacres.scene.placeFarmer("homestead", { x: 496, y: 344 }));
  await page.evaluate(() => {
    const box = document.createElement("input");
    box.type = "checkbox";
    document.querySelector("main")!.append(box);
    box.focus();
    window.dispatchEvent(new Event("gamepadconnected"));
  });
  const start = await position(page);
  await page.evaluate(() => { (window as unknown as Pad).__pad.axes[1] = 1; });
  await expect.poll(async () => (await position(page)).y).toBeGreaterThan(start.y + 8);
});
