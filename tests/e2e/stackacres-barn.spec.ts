import { expect, test, type BrowserContext, type Page } from "./fixtures";

/**
 * The barn routine, end to end: buy an animal, open the barn off the HUD,
 * find it there by name, tend it, and watch the card and the badge both
 * settle into "done for today" without a reload.
 *
 * The second tend is the point of the last test. One tend per animal per UTC
 * day is enforced in three places -- the button disables itself, the
 * optimistic guess refuses to make one, and the server's own UPDATE carries
 * the day in its where clause -- and this is the only check that all three
 * agree from the outside.
 */

const ADMIN_SECRET = "playwright-admin-secret";
const LANDSCAPE_PHONE = { width: 844, height: 390 };
const LANDSCAPE_TABLET = { width: 1024, height: 640 };

async function farmAction(context: BrowserContext, data: Record<string, unknown>) {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `setup ${String(data.action)} failed`).toBe(true);
  return response;
}

/**
 * A funded farm with `animals` cattle already bought, opened on a landscape
 * phone. The animals go in over the API rather than through the shop, which
 * is a different feature's flow and not what this spec is about.
 */
async function openBarnFarm(context: BrowserContext, page: Page, animals = 2) {
  const profileResponse = await context.request.post("/api/profile");
  expect(profileResponse.ok()).toBe(true);
  const { profile } = (await profileResponse.json()) as {
    profile: { id: string; goldBalance: number };
  };

  const sessionResponse = await context.request.post("/api/admin/session", {
    data: { secret: ADMIN_SECRET },
  });
  expect(sessionResponse.ok()).toBe(true);

  const accessResponse = await context.request.post("/api/admin/stackacres-access", {
    data: { profileId: profile.id, allowed: true },
  });
  expect(accessResponse.ok()).toBe(true);

  const topUp = await context.request.post("/api/admin/gold/adjust", {
    data: { profileId: profile.id, delta: 400_000 - profile.goldBalance },
  });
  expect(topUp.ok()).toBe(true);

  for (let bought = 0; bought < animals; bought += 1) {
    await farmAction(context, { action: "stock", stock: "cattle" });
  }

  // Ray's one-time welcome covers the screen and would swallow the first tap.
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
      // Private browsing or blocked storage: nothing to do here either.
    }
  });
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    HTMLMediaElement.prototype.pause = () => {};
  });

  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 15_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  return profile;
}

async function openBarn(page: Page, waiting?: number) {
  await page.getByRole("button", { name: /^more$/i }).click();
  const animals = page.getByRole("button", { name: /^Animals/ });
  if (waiting !== undefined) await expect(animals.locator("strong")).toHaveText(String(waiting));
  await animals.click();
  const sheet = page.getByRole("dialog", { name: "Who lives here" });
  await expect(sheet).toBeVisible();
  return sheet;
}

test.use({ viewport: LANDSCAPE_TABLET, hasTouch: true });

test("the barn lists every animal by name, with a status and a mood", async ({ context, page }) => {
  await openBarnFarm(context, page, 2);

  const sheet = await openBarn(page);
  const cards = sheet.locator(".sa-barn-card");
  await expect(cards).toHaveCount(2);

  // A name, not "Cattle Pen #2": the whole point of the feature.
  const first = cards.first();
  await expect(first.locator(".sa-barn-who strong")).not.toHaveText("");
  await expect(first.locator(".sa-barn-kind")).toHaveText("Cattle Pen");
  // Fresh animals are fed and untended, so both say the same thing.
  await expect(first.locator(".sa-barn-status")).toHaveText("Needs attention");
  await expect(first.locator(".sa-barn-mood")).toHaveText("Restless");
});

test("tending an animal answers straight away and does not charge anything", async ({
  context,
  page,
}) => {
  await openBarnFarm(context, page, 1);

  const goldBefore = await page.locator(".floor-wallet strong").textContent();
  const sheet = await openBarn(page);
  const card = sheet.locator(".sa-barn-card").first();
  const name = await card.locator(".sa-barn-who strong").textContent();

  await card.getByRole("button", { name: /^Tend/ }).click();

  // Optimistic: the card settles without waiting for the round trip.
  await expect(card.getByRole("button", { name: "Tended" })).toBeVisible({ timeout: 2_000 });
  await expect(card.locator(".sa-barn-status")).toHaveText("Content");
  await expect(card.locator(".sa-barn-streak")).toHaveText("1 day streak");
  // Same animal throughout -- the name is derived from its id, so it cannot
  // change under a re-render.
  await expect(card.locator(".sa-barn-who strong")).toHaveText(name ?? "");

  // Tending is free. Gold must not have moved.
  await expect(page.locator(".floor-wallet strong")).toHaveText(goldBefore ?? "");
});

test("a tend survives a reload, and the same day cannot be tended twice", async ({
  context,
  page,
}) => {
  await openBarnFarm(context, page, 1);

  const sheet = await openBarn(page);
  const card = sheet.locator(".sa-barn-card").first();
  await card.getByRole("button", { name: /^Tend/ }).click();
  await expect(card.getByRole("button", { name: "Tended" })).toBeVisible({ timeout: 2_000 });

  // The server kept it: a fresh page still shows the animal as tended.
  await page.reload();
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 15_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });

  const reopened = await openBarn(page);
  const sameCard = reopened.locator(".sa-barn-card").first();
  await expect(sameCard.getByRole("button", { name: "Tended" })).toBeVisible();
  await expect(sameCard.getByRole("button", { name: "Tended" })).toBeDisabled();
  await expect(sameCard.locator(".sa-barn-streak")).toHaveText("1 day streak");

  // And the server refuses it directly too, not just the greyed-out button.
  const second = await context.request.post("/api/stackacres/actions", {
    data: { action: "care", unitId: await firstUnitId(context) },
  });
  expect(second.status()).toBe(409);
});

/** The id of the farm's first animal, read back off the farm's own read. */
async function firstUnitId(context: BrowserContext): Promise<string> {
  const response = await context.request.get("/api/stackacres");
  expect(response.ok()).toBe(true);
  const { units } = (await response.json()) as { units: { id: string; stock: string }[] };
  const animal = units.find((unit) => unit.stock === "cattle");
  if (!animal) throw new Error("no cattle on this farm");
  return animal.id;
}

test.describe("on a landscape phone", () => {
  test.use({ viewport: LANDSCAPE_PHONE, hasTouch: true, isMobile: true });

  test("the barn is reachable from the farm menu", async ({ context, page }) => {
    await openBarnFarm(context, page, 1);

    const sheet = await openBarn(page);
    const card = sheet.locator(".sa-barn-card").first();
    await card.getByRole("button", { name: /^Tend/ }).click();
    await expect(card.getByRole("button", { name: "Tended" })).toBeVisible({ timeout: 2_000 });
  });
});

test("the badge counts what still wants something and clears when nothing does", async ({
  context,
  page,
}) => {
  await openBarnFarm(context, page, 2);

  const sheet = await openBarn(page, 2);
  const cards = sheet.locator(".sa-barn-card");
  for (const index of [0, 1]) {
    await cards.nth(index).getByRole("button", { name: /^Tend/ }).click();
    await expect(cards.nth(index).getByRole("button", { name: "Tended" })).toBeVisible({ timeout: 2_000 });
    if (index === 0) {
      await sheet.getByRole("button", { name: "Done" }).click();
      await openBarn(page, 1);
    }
  }
  await expect(sheet.getByText("Everyone has had your time today.")).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: /^more$/i }).click();
  await expect(page.getByRole("button", { name: "Animals", exact: true })).toBeVisible();
});
