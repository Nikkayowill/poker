import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, standAt } from "./farm";
import { thanksFor } from "@/lib/stackacres/talk/gifts";
import type { StackAcresWorldCallbacks } from "@/components/arcade/stackacres/world-contract";

interface TopdownHandle {
  scene: {
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    npcSprites: Map<string, { sprite: { visible: boolean; x: number; y: number } }>;
    startTalk: (name: string) => boolean;
    callbacks: Pick<StackAcresWorldCallbacks, "talkSituation">;
    travelling: boolean;
  };
}

type Handle = { __stackacres: TopdownHandle };

async function inTown(page: Page, hour: number) {
  await page.evaluate((h) => (window as unknown as Handle).__stackacres.scene.setClock(h), hour);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("city", { x: 860, y: 648 }));
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.travelling), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(500);
}

test("walking up to a townsperson does not open their dialogue", async ({ context, page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await inTown(page, 11);

  const where = await page.evaluate(() => {
    const node = (window as unknown as Handle).__stackacres.scene.npcSprites.get("mabel");
    return node ? { x: node.sprite.x, y: node.sprite.y } : null;
  });
  expect(where).not.toBeNull();
  await standAt(page, "city", { x: where!.x - 14, y: where!.y + 8 });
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
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await inTown(page, 11);

  // Whoever is standing most on their own. Two neighbours side by side share the tap, and it answered for the
  // wrong one on the days Ada stood next to Mabel.
  const where = await page.evaluate(() => {
    const about = [...(window as unknown as Handle).__stackacres.scene.npcSprites.entries()]
      .filter(([, node]) => node.sprite.visible)
      .map(([name, node]) => ({ name, x: node.sprite.x, y: node.sprite.y }));
    const alone = (one: (typeof about)[number]) =>
      Math.min(...about.filter((other) => other !== one).map((other) => Math.hypot(other.x - one.x, other.y - one.y)));
    return about.sort((a, b) => alone(b) - alone(a))[0] ?? null;
  });
  expect(where).not.toBeNull();
  await standAt(page, "city", { x: where!.x - 14, y: where!.y + 8 });
  const tap = await page.evaluate(({ x, y }) => (window as unknown as Handle).__stackacres.scene.clientPointFor(x, y - 12), where!);
  await page.mouse.click(tap.x, tap.y);

  const card = page.locator(`[data-dock-card="town-${where!.name}"]`);
  await expect(card).toBeVisible({ timeout: 10_000 });
  const choices = card.locator(".sa-dock-choice");
  const said = card.locator(".sa-speech-line .sr-only");
  await expect(said).not.toHaveText("");
  const first = await said.textContent();
  await expect(choices.filter({ hasText: "See you" })).toHaveCount(1);
  expect(await choices.count()).toBeLessThanOrEqual(4);

  await choices.first().click();
  await expect(said).not.toHaveText(first ?? "");
});

async function openGifts(page: Page, name: string) {
  const at = await page.evaluate((npc) => {
    const { x, y } = (window as unknown as Handle).__stackacres.scene.npcSprites.get(npc)!.sprite;
    return { x: x - 14, y: y + 8 };
  }, name);
  await standAt(page, "city", at);
  await page.evaluate((npc) => (window as unknown as Handle).__stackacres.scene.startTalk(npc), name);
  await page.locator(`[data-dock-card="town-${name}"]`).getByRole("button", { name: "Got something for you" }).click();
}

test("giving a gift: one card, thanks in their own words, and the X closes it", async ({ context, page }) => {
  test.setTimeout(120_000);
  const profileId = await admitGuest(context);
  const wood = await context.request.post("/api/admin/stackacres-items", { data: { profileId, item: "wood", delta: 2 } });
  expect(wood.ok(), await wood.text()).toBe(true);
  await openSave(page, { hour: 11 });
  await inTown(page, 11);

  // Vince likes wood.
  await openGifts(page, "vince");

  const card = page.getByRole("dialog", { name: "Talk to Vince" });
  await expect(card).toBeVisible();
  await expect(page.locator('[data-dock-card="town-vince"]')).toHaveCount(0);
  await expect(card.locator(".sa-gift-dialogue-item").first()).toContainText(/Loved|Liked/);
  await card.locator(".sa-gift-dialogue-item", { hasText: "Wood" }).first().click();
  await expect(card.locator(".sa-speech-line .sr-only")).toHaveText(thanksFor("vince", "wood", 2));
  await expect(card).toContainText("Vince is getting to know you. 7 more friendship points until you're friends.");
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);
});

test("a late gift reply updates Vince without replacing Elsie's open gift card", async ({ context, page }) => {
  const profileId = await admitGuest(context);
  expect((await context.request.post("/api/admin/stackacres-items", { data: { profileId, item: "wood", delta: 2 } })).ok()).toBe(true);
  await openSave(page, { hour: 11 });
  await inTown(page, 11);

  const release = Promise.withResolvers<void>();
  await page.route("**/api/stackacres/actions", async (route) => {
    if (route.request().postDataJSON().action !== "give-gift") return route.continue();
    const response = await route.fetch();
    await release.promise;
    await route.fulfill({ response });
  });
  await openGifts(page, "vince");
  const vince = page.getByRole("dialog", { name: "Talk to Vince" });
  await vince.getByRole("button", { name: /Wood/ }).click();
  await vince.getByRole("button", { name: "Close" }).click();
  await openGifts(page, "elsie");
  const elsie = page.getByRole("dialog", { name: "Talk to Elsie" });
  await expect(elsie).toContainText("you have 2");
  release.resolve();
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.callbacks.talkSituation("vince").points)).toBe(2);
  await expect(elsie).toContainText("you have 1");
});
