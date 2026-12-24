import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { tapTownPerson } from "./town-people";

/**
 * The first loop is grounded in the world: a new farm gets Ray's pouch of
 * radish seed, and every other seed is Cora's at the city market.
 */

interface Handle {
  __stackacres: {
    scene: {
      clientPointFor: (x: number, y: number) => { x: number; y: number };
      placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
      setClock: (hour: number | null) => void;
      areaName: string;
      travelling: boolean;
    };
  };
}

async function admit(context: BrowserContext): Promise<void> {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect(
    (await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok(),
  ).toBe(true);
  // The first-visit tour is its own spec's business.
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
}

const farm = async (context: BrowserContext) =>
  (await (await context.request.get("/api/stackacres")).json()) as {
    profile: { goldBalance: number };
    seedStock: Record<string, number>;
  };

async function start(page: Page) {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

test("a new farm is handed Ray's pouch on its first visit, once", async ({ context, page }) => {
  await admit(context);
  // Every fresh farm in this suite skips the first run; ask for it.
  await page.goto("/games/stackacres?firstrun=1");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();

  await expect.poll(async () => (await farm(context)).seedStock.radish, { timeout: 10_000 }).toBe(3);

  // A second claim, from a second tab or a cleared browser, gives nothing more.
  const again = await context.request.post("/api/stackacres/actions", { data: { action: "claim-starter-seeds" } });
  expect(again.ok()).toBe(true);
  expect((await farm(context)).seedStock.radish).toBe(3);
});

test("a delayed starter claim stays on its original farm across two tabs", async ({ context, page }) => {
  await admit(context);
  const other = await context.newPage();
  let resume!: () => void;
  const hold = new Promise<void>((resolve) => { resume = resolve; });
  await page.route("**/api/stackacres/actions", async (route) => {
    if (route.request().postDataJSON().action === "claim-starter-seeds") await hold;
    await route.continue();
  });
  const claim = page.waitForRequest((req) => req.url().endsWith("/stackacres/actions") &&
    req.postDataJSON().action === "claim-starter-seeds");
  await page.goto("/games/stackacres?firstrun=1");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  const first = (await claim).headers()["x-stackacres-save"];
  expect(first).toMatch(/^1:/);
  await other.goto("/games/stackacres");
  await other.getByRole("button", { name: "Play", exact: true }).click();
  await other.getByRole("button", { name: "Start a new farm in save slot 2" }).click();
  await other.getByPlaceholder("Maple Hollow").fill("Pine");
  const read = other.waitForRequest((req) => req.url().endsWith("/api/stackacres"));
  await other.getByRole("button", { name: "Start farm" }).click();
  const second = (await read).headers()["x-stackacres-save"];
  expect(second).toMatch(/^2:/);
  resume();
  const seeds = async (target: string) => {
    const response = await context.request.get("/api/stackacres", { headers: { "X-StackAcres-Save": target } });
    expect(response.ok()).toBe(true);
    return (await response.json()).seedStock.radish ?? 0;
  };
  await expect.poll(() => seeds(first)).toBe(3);
  expect(await seeds(second)).toBe(0);
});

test("Cora sells seed at the city market", async ({ context, page }) => {
  await admit(context);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await start(page);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setClock(11));

  // Over the west bridge, then to the stalls where Cora stands.
  await tapTownPerson(page, "cora");

  const sheet = page.getByRole("dialog", { name: "Seed seller" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Cora");
  await expect(sheet).toContainText("Wheat is a forgiving crop");
  await expect(sheet).not.toContainText("early");
  await expect(sheet).toContainText("The rest can wait");
  const wheat = sheet.locator(".sa-stock-card", { hasText: "Wheat" });
  await expect(wheat).toBeVisible();

  const before = await farm(context);
  await wheat.getByRole("button", { name: /Buy/ }).first().click();
  await expect.poll(async () => (await farm(context)).seedStock.wheat ?? 0, { timeout: 10_000 }).toBeGreaterThan(before.seedStock.wheat ?? 0);
  expect((await farm(context)).profile.goldBalance).toBeLessThan(before.profile.goldBalance);
});

test("a tab whose farm was replaced goes back to the save list", async ({ context, page }) => {
  await admit(context);
  await start(page);
  const title = page.getByRole("dialog", { name: "Choose a farm" });
  await expect(title).toHaveCount(0);
  const cached = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("stackacres-view:")));
  await expect.poll(async () => (await cached()).length).toBe(1);

  // Memory mode cannot delete a save, so the tab is made to name a generation the server no longer has.
  await page.route("**/api/stackacres", (route) =>
    route.continue({
      headers: { ...route.request().headers(), "x-stackacres-save": "1:00000000-0000-4000-8000-000000000000" },
    }),
  );
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await expect(title).toBeVisible();
  await expect(title).toContainText("That farm save is gone.");
  await page.unroute("**/api/stackacres");
  await title.getByRole("button", { name: "Open farm save 1" }).click();
  await expect(title).toHaveCount(0);
});
