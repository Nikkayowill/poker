import { expect, test, type BrowserContext, type Page } from "./fixtures";

/**
 * The Market's owner (lib/stackacres/market-deal.ts): in the store with his two men on his days and hours, gone
 * the rest of the week, sells it on a loan with nothing down, and is gone for good once it is bought.
 */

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
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect((await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 30_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

const owner = (page: Page) => scene(page, (s) => s.npcPoint("marlowe"));

test("he is in the store on his days, gone on the others, and sells it on a loan", async ({ context, page }) => {
  test.setTimeout(120_000);
  await openFarm(context, page);

  // A day he is not about: nobody in the doorway.
  await scene(page, (s) => {
    s.setClock(11);
    s.setDaySource(() => 0);
  });
  await scene(page, (s) => s.placeFarmer("grocery", { x: 224, y: 244 }));
  await page.waitForTimeout(1800);
  expect(await owner(page)).toBeNull();

  // His day, mid-morning: he and both men are there.
  await scene(page, (s) => s.setDaySource(() => 2));
  await expect.poll(() => owner(page), { timeout: 10_000 }).not.toBeNull();
  expect(await scene(page, (s) => s.npcPoint("rocco"))).not.toBeNull();
  expect(await scene(page, (s) => s.npcPoint("dutch"))).not.toBeNull();

  // Evening of the same day: gone again.
  await scene(page, (s) => s.setClock(19));
  await expect.poll(() => owner(page), { timeout: 10_000 }).toBeNull();
  await scene(page, (s) => s.setClock(11));
  await expect.poll(() => owner(page), { timeout: 10_000 }).not.toBeNull();

  // Tap him and take the loan with nothing down.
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
  await expect(sheet).toContainText("You won't be seeing me again");
  await sheet.getByRole("button", { name: "Go see your Market" }).click();

  // He and his men are gone for good, even on his day.
  await expect.poll(() => owner(page), { timeout: 10_000 }).toBeNull();
  expect(await scene(page, (s) => s.npcPoint("rocco"))).toBeNull();
  expect(await scene(page, (s) => s.npcPoint("dutch"))).toBeNull();
});
