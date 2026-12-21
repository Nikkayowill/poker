import { expect, test, type BrowserContext, type Page } from "./fixtures";

/** Tapping a townsperson who doesn't trade puts their card in the dialog dock with Chat as the only choice. Walking up to them shows a greeting over their head and opens nothing. */

interface TopdownHandle {
  scene: {
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    npcSprites: Map<string, { sprite: { visible: boolean; x: number; y: number } }>;
    travelling: boolean;
  };
}

type Handle = { __stackacres: TopdownHandle };

async function openFarm(context: BrowserContext, page: Page) {
  const profileResponse = await context.request.post("/api/profile");
  expect(profileResponse.ok()).toBe(true);
  const { profile } = (await profileResponse.json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  const access = await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } });
  expect(access.ok()).toBe(true);
  // The first-visit tour would sit over the map; it is its own spec's business.
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
      // Blocked storage: Ray's welcome would show, and no tap here goes near it.
    }
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setClock(11));
}

async function place(page: Page, area: string, at: { x: number; y: number }) {
  await page.evaluate(({ area, at }) => (window as unknown as Handle).__stackacres.scene.placeFarmer(area, at), { area, at });
  await page.waitForTimeout(300);
}


async function inTown(page: Page, hour: number) {
  await page.evaluate((h) => (window as unknown as Handle).__stackacres.scene.setClock(h), hour);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("city", { x: 330, y: 540 }));
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.travelling), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(500);
}

test("walking up to a townsperson does not open their dialogue", async ({ context, page }) => {
  // With reduced motion the greeting fires as soon as he is within reach, so this does not depend on how the townsperson wanders.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openFarm(context, page);
  await inTown(page, 11);

  const where = await page.evaluate(() => {
    const node = (window as unknown as Handle).__stackacres.scene.npcSprites.get("mabel");
    return node ? { x: node.sprite.x, y: node.sprite.y } : null;
  });
  expect(where).not.toBeNull();
  await place(page, "city", { x: where!.x - 14, y: where!.y + 8 });
  // A greeting line used to show its card for a few seconds, so watch the whole stretch rather than look once at the end.
  const seen = await page.evaluate(() => new Promise<number>((resolve) => {
    let most = 0;
    const timer = window.setInterval(() => {
      most = Math.max(most, document.querySelectorAll("[data-dock-card]").length);
    }, 50);
    window.setTimeout(() => {
      window.clearInterval(timer);
      resolve(most);
    }, 4_000);
  }));
  expect(seen).toBe(0);
});

test("tapping a townsperson starts a conversation, and the farmer picks what to say back", async ({ context, page }) => {
  await openFarm(context, page);
  await inTown(page, 11);

  const where = await page.evaluate(() => {
    const node = (window as unknown as Handle).__stackacres.scene.npcSprites.get("mabel");
    return node ? { x: node.sprite.x, y: node.sprite.y } : null;
  });
  expect(where).not.toBeNull();
  await place(page, "city", { x: where!.x - 14, y: where!.y + 8 });
  const tap = await page.evaluate(({ x, y }) => (window as unknown as Handle).__stackacres.scene.clientPointFor(x, y - 12), where!);
  await page.mouse.click(tap.x, tap.y);

  const card = page.locator('[data-dock-card="town-mabel"]');
  await expect(card).toBeVisible({ timeout: 10_000 });
  const choices = card.locator(".sa-dock-choice");
  const said = card.locator(".sa-speech-line .sr-only");
  await expect(said).not.toHaveText("");
  const first = await said.textContent();
  // Topics to bring up, never more than two, and a way to leave.
  await expect(choices.filter({ hasText: "See you" })).toHaveCount(1);
  expect(await choices.count()).toBeLessThanOrEqual(4);

  await choices.first().click();
  await expect(said).not.toHaveText(first ?? "");
});
