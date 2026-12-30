import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { enterFarm, grantAccess, unlockAdmin } from "./farm";

test.use({ viewport: { width: 932, height: 430 } });

interface Scene {
  setClock: (hour: number | null) => void;
  setDaySource: (source: () => number) => void;
  placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
  clientPointFor: (x: number, y: number) => { x: number; y: number };
  npcPoint: (name: string) => { x: number; y: number } | null;
  areaName: string;
  travelling: boolean;
}
const scene = <T,>(page: Page, run: (scene: Scene) => T) =>
  page.evaluate(`(${run.toString()})(window.__stackacres.scene)`) as Promise<Awaited<T>>;

async function openFarm(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await enterFarm(page);
}

const owner = (page: Page) => scene(page, (s) => s.npcPoint("marlowe"));

test("he is in the store on his days, gone on the others, and sells it on a loan", async ({ context, page }) => {
  test.setTimeout(120_000);
  await openFarm(context, page);

  await scene(page, (s) => {
    s.setClock(11);
    s.setDaySource(() => 0);
  });
  await scene(page, (s) => s.placeFarmer("grocery", { x: 224, y: 244 }));
  await page.waitForTimeout(1800);
  expect(await owner(page)).toBeNull();

  await scene(page, (s) => s.setDaySource(() => 2));
  await expect.poll(() => owner(page), { timeout: 10_000 }).not.toBeNull();
  expect(await scene(page, (s) => s.npcPoint("rocco"))).not.toBeNull();
  expect(await scene(page, (s) => s.npcPoint("dutch"))).not.toBeNull();

  await scene(page, (s) => s.setClock(19));
  await expect.poll(() => owner(page), { timeout: 10_000 }).toBeNull();
  await scene(page, (s) => s.setClock(11));
  await expect.poll(() => owner(page), { timeout: 10_000 }).not.toBeNull();

  const at = (await owner(page))!;
  const client = await page.evaluate(([x, y]) => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.clientPointFor(x, y), [at.x, at.y + 4]);
  await page.mouse.click(client.x, client.y);
  const sheet = page.getByRole("dialog", { name: "Mr. Marlowe" });
  await expect(sheet).toBeVisible({ timeout: 10_000 });
  await sheet.getByRole("button", { name: /I farm just up the road/ }).click();
  await expect(sheet).toContainText("100,000 Gold");
  await sheet.getByRole("button", { name: /A loan/ }).click();
  await expect(sheet).toContainText("You owe 125,000 Gold");
  await sheet.getByRole("button", { name: /Nothing down/ }).click();
  // Choosing terms signs nothing. Dragging the thumb across does.
  const sign = sheet.getByRole("button", { name: /^Swipe to owe 125,000/ });
  await sign.scrollIntoViewIfNeeded();
  const thumb = (await sign.boundingBox())!;
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2);
  await page.mouse.down();
  await page.mouse.move(thumb.x + 900, thumb.y + thumb.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(sheet).toContainText("You'll find me running the restaurant");
  await sheet.getByRole("button", { name: "Go see your Market" }).click();

  await expect.poll(() => owner(page), { timeout: 10_000 }).toBeNull();
  expect(await scene(page, (s) => s.npcPoint("rocco"))).toBeNull();
  expect(await scene(page, (s) => s.npcPoint("dutch"))).toBeNull();
});
