import { expect, test, type BrowserContext, type Page } from "./fixtures";
test.use({ viewport: { width: 932, height: 430 } });

async function openStackAcres(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string; goldBalance: number } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect((await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
  expect((await context.request.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta: 20_000 - profile.goldBalance } })).ok()).toBe(true);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await enterFarm(page);
}

async function enterFarm(page: Page) {
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 15_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres));
  await page.waitForTimeout(1500);
}

test("a Stew Pot opens a cooking opportunity without awarding a meal", async ({ context, page }) => {
  await openStackAcres(context, page);
  const built = await context.request.post("/api/stackacres/actions", { data: { action: "place-machine", kind: "stew_pot" } });
  expect(built.ok()).toBe(true);
  await enterFarm(page);
  await expect(page.getByRole("dialog", { name: "Stew" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Farm Journal/ }).click();
  await page.getByRole("tab", { name: "Opportunities" }).click();
  await page.getByText("Cook stew", { exact: true }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Stew still needs");
});
