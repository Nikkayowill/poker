import { expect, test, type BrowserContext, type Page } from "./fixtures";

/**
 * The farmer's wardrobe, walked in the real engine: the looking-glass in the farmhouse opens it, a new look is
 * saved and drawn on the map, it is still his look after a reload, and a first visit offers "make your farmer".
 * lib/stackacres/wardrobe/bake.test.ts pins the bake itself against build.py's own sheets.
 */

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
    areaName: string;
    travelling: boolean;
    textures: { exists: (key: string) => boolean };
  };
}

type Handle = { __stackacres: TopdownHandle };

async function openFarm(context: BrowserContext, page: Page, query = "") {
  const profileResponse = await context.request.post("/api/profile");
  expect(profileResponse.ok()).toBe(true);
  const { profile } = (await profileResponse.json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  const access = await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } });
  expect(access.ok()).toBe(true);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await page.goto(`/games/stackacres${query}`);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setClock(11));
}

async function tapMap(page: Page, x: number, y: number) {
  const at = await page.evaluate((p) => (window as unknown as Handle).__stackacres.scene.clientPointFor(p.x, p.y), { x, y });
  await page.mouse.click(at.x, at.y);
}

/** The looking-glass prop in the farmhouse: its middle, from area.json (foot y 48, 32 tall). */
const MIRROR = { x: 296, y: 32 };

const wearingBaked = (page: Page) =>
  page.evaluate(() => (window as unknown as Handle).__stackacres.scene.textures.exists("farmer-look-1"));

test("the looking-glass changes his look, and it is still his look after a reload", async ({ context, page }) => {
  test.setTimeout(150_000);
  await openFarm(context, page);
  expect(await wearingBaked(page)).toBe(false);

  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("farmhouse", { x: 284, y: 150 }));
  await page.waitForTimeout(400);
  await tapMap(page, MIRROR.x, MIRROR.y);
  const sheet = page.getByRole("dialog", { name: "Wardrobe" });
  await expect(sheet).toBeVisible({ timeout: 10_000 });

  await sheet.getByRole("tab", { name: "Hair" }).click();
  await sheet.getByRole("radio", { name: "Tuft" }).click();
  await sheet.getByRole("button", { name: "Wear this" }).click();
  await expect(sheet).toBeHidden({ timeout: 10_000 });
  await expect.poll(() => wearingBaked(page), { timeout: 15_000 }).toBe(true);

  const saved = await context.request.get("/api/stackacres/wardrobe");
  expect(saved.ok()).toBe(true);
  const { wardrobe, chosen } = (await saved.json()) as { wardrobe: { look: { picks: { hair: { item: string } } } }; chosen: boolean };
  expect(chosen).toBe(true);
  expect(wardrobe.look.picks.hair.item).toBe("hair-tuft");

  await page.reload();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await expect.poll(() => wearingBaked(page), { timeout: 20_000 }).toBe(true);
});

test("a colour picked from the swatches is saved and drawn", async ({ context, page }) => {
  test.setTimeout(150_000);
  await openFarm(context, page);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("farmhouse", { x: 284, y: 150 }));
  await page.waitForTimeout(400);
  await tapMap(page, MIRROR.x, MIRROR.y);
  const sheet = page.getByRole("dialog", { name: "Wardrobe" });
  await expect(sheet).toBeVisible({ timeout: 10_000 });

  await sheet.getByRole("tab", { name: "Clothes" }).click();
  await sheet.getByRole("radio", { name: "Red", exact: true }).click();
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await sheet.getByRole("radio", { name: "Blue-black", exact: true }).click();
  await sheet.getByRole("button", { name: "Wear this" }).click();
  await expect(sheet).toBeHidden({ timeout: 10_000 });
  await expect.poll(() => wearingBaked(page), { timeout: 15_000 }).toBe(true);

  const saved = await context.request.get("/api/stackacres/wardrobe");
  const { wardrobe } = (await saved.json()) as {
    wardrobe: { look: { picks: { outfit: { item: string; colour: string }; hair: { colour: string } } } };
  };
  expect(wardrobe.look.picks.outfit).toEqual({ item: "outfit-dungarees", colour: "cloth-red" });
  expect(wardrobe.look.picks.hair.colour).toBe("hair-blue");
});

test("a paid hat can be tried on free but not worn without buying it", async ({ context, page }) => {
  test.setTimeout(120_000);
  await openFarm(context, page);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("farmhouse", { x: 284, y: 150 }));
  await page.waitForTimeout(400);
  await tapMap(page, MIRROR.x, MIRROR.y);
  const sheet = page.getByRole("dialog", { name: "Wardrobe" });
  await expect(sheet).toBeVisible({ timeout: 10_000 });
  await sheet.getByRole("tab", { name: "Hat" }).click();
  await sheet.getByRole("radio", { name: /Wide hat/ }).click();
  await expect(sheet.getByText(/Trying it on is free/)).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Wear this" })).toBeDisabled();

  // The server refuses it too, whatever the sheet says. Everything else in this look is the free starter set,
  // so the only thing it can be turned down for is the hat not being owned.
  const lookWith = (hat: { item: string; colour: string }) => ({
    body: "male",
    picks: {
      skin: { item: "skin", colour: "skin-light" },
      eyes: { item: "eyes", colour: "eye-blue" },
      hair: { item: "hair-short", colour: "hair-brown-light" },
      outfit: { item: "outfit-dungarees", colour: "cloth-black" },
      hat,
    },
  });
  // A save quotes the revision it was made from. Without it the server refuses any look, owned or not.
  const { revision: expectedRevision } = await (await context.request.get("/api/stackacres/wardrobe")).json();
  const refused = await context.request.post("/api/stackacres/wardrobe", {
    data: { action: "save-look", expectedRevision, look: lookWith({ item: "hat-bamboo-hat", colour: "cloth-brown" }) },
  });
  expect(refused.status()).toBe(400);
  expect((await refused.json()).error).toBe("That look isn't available.");
  const same = await context.request.post("/api/stackacres/wardrobe", {
    data: { action: "save-look", expectedRevision, look: lookWith({ item: "hat-straw-hat", colour: "cloth-green" }) },
  });
  expect(same.ok()).toBe(true);
});

test("a first visit offers make your farmer once", async ({ context, page }) => {
  test.setTimeout(120_000);
  await openFarm(context, page, "?farmer=1");
  const sheet = page.getByRole("dialog", { name: "Make your farmer" });
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await sheet.getByRole("button", { name: "Keep this farmer" }).click();
  await expect(sheet).toBeHidden({ timeout: 10_000 });
  const saved = await context.request.get("/api/stackacres/wardrobe");
  expect(((await saved.json()) as { chosen: boolean }).chosen).toBe(true);
});

test("a first visit whose save fails can be skipped, and is not offered again", async ({ context, page }) => {
  test.setTimeout(120_000);
  await page.route("**/api/stackacres/wardrobe", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await openFarm(context, page, "?farmer=1");
  const sheet = page.getByRole("dialog", { name: "Make your farmer" });
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect(sheet.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Start farming" }).click();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await sheet.getByRole("button", { name: "Skip for now" }).click();
  await expect(sheet).toBeHidden();
  await page.waitForTimeout(1500);
  await expect(sheet).toBeHidden();
});

test("saving an outfit leaves his sprite alone", async ({ context, page }) => {
  test.setTimeout(150_000);
  await openFarm(context, page);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("farmhouse", { x: 284, y: 150 }));
  await page.waitForTimeout(400);
  await tapMap(page, MIRROR.x, MIRROR.y);
  const sheet = page.getByRole("dialog", { name: "Wardrobe" });
  await expect(sheet).toBeVisible({ timeout: 10_000 });
  await sheet.getByRole("tab", { name: "Hair" }).click();
  await sheet.getByRole("radio", { name: "Tuft" }).click();
  await sheet.getByRole("button", { name: "Wear this" }).click();
  await expect.poll(() => wearingBaked(page), { timeout: 15_000 }).toBe(true);

  await tapMap(page, MIRROR.x, MIRROR.y);
  await expect(sheet).toBeVisible({ timeout: 10_000 });
  await sheet.getByRole("tab", { name: "Outfits" }).click();
  await sheet.getByRole("button", { name: "Save this look here" }).first().click();
  await expect(sheet.getByRole("button", { name: "Wear" }).first()).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  const second = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.textures.exists("farmer-look-2"));
  expect(second).toBe(false);
});
