import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "./fixtures";

/**
 * Getting around StackAcres on foot: the Homestead's west gate opens onto the Country Road, the road ends at
 * Town Square, and the map only shows where you are. Set STACKACRES_TRANSIT_SHOTS=<run> to keep pictures in
 * artifacts/screenshots/transit/<run>/.
 */

const ADMIN_SECRET = "playwright-admin-secret";
const PHONE = { width: 844, height: 390 };
const SHOTS = process.env.STACKACRES_TRANSIT_SHOTS ?? "";
const OUT = path.join(process.cwd(), "artifacts", "screenshots", "transit", SHOTS || "unset");

interface Handle {
  __stackacres: {
    scene: {
      clientPointFor: (x: number, y: number) => { x: number; y: number };
      placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
      takeExit: (at: { x: number; y: number }) => boolean;
      setRevival: (stages: { gym: number; shelter: number; grocery: number; safety: number }) => void;
      currentPlace: () => string;
      areaName: string;
      pos: { x: number; y: number };
    };
  };
}

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };
  const granted = await admin.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } });
  expect(granted.ok()).toBe(true);
}

async function openFarm(browser: Browser): Promise<{ page: Page; errors: string[]; close: () => Promise<void> }> {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const close = async () => {
    await farmerContext.close();
    await adminContext.close();
  };
  const unlocked = await adminContext.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } });
  expect(unlocked.ok()).toBe(true);
  await admitFarmer(farmerContext, adminContext.request);
  const page = await farmerContext.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) errors.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && !/favicon/.test(response.url())) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    HTMLMediaElement.prototype.pause = () => {};
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
      // Blocked storage: Ray's welcome shows and the dismiss loop below handles it.
    }
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 15_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(2_000);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const welcome = page.locator(".profile-overlay .sa-cta");
    if ((await welcome.count()) === 0) break;
    await welcome.first().click();
    await page.waitForTimeout(300);
  }
  return { page, errors, close };
}

const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

const where = (page: Page) => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.areaName);

/** Taps a map point the way a finger would. */
async function tapMap(page: Page, x: number, y: number) {
  const at = await page.evaluate(([px, py]) => (window as unknown as Handle).__stackacres.scene.clientPointFor(px, py), [x, y]);
  await page.mouse.click(at.x, at.y);
}

test("walking out of the Homestead's west edge crosses the Country Road into Town Square", async ({ browser }) => {
  test.setTimeout(240_000);
  const { page, errors, close } = await openFarm(browser);
  try {
    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", { x: 120, y: 604 }));
    await page.waitForTimeout(800);
    await shot(page, "01-homestead-west-edge");
    await tapMap(page, 4, 604);
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("roadside");
    await page.waitForTimeout(1_200);
    await shot(page, "02-country-road-arrival");
    expect(await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.currentPlace())).toBe("roadside");

    // The road is long enough to feel like a walk: nobody is through it in a couple of seconds.
    await page.waitForTimeout(1_500);
    expect(await where(page)).toBe("roadside");

    // A tap off the edge of the screen can't land, so walk west in two hops: to the far side of what is on
    // screen, then out through the gate.
    await tapMap(page, 300, 152);
    await page.waitForTimeout(2_500);
    await shot(page, "03-country-road-middle");
    await tapMap(page, 120, 152);
    await page.waitForTimeout(3_500);
    await tapMap(page, 4, 152);
    await expect.poll(() => where(page), { timeout: 40_000 }).toBe("city");
    await page.waitForTimeout(1_500);
    await shot(page, "04-town-square-arrival");

    // And back the same way.
    const pos = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.pos);
    await tapMap(page, 1678, pos.y);
    await expect.poll(() => where(page), { timeout: 40_000 }).toBe("roadside");
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("the map shows where you are and has nothing to tap", async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, errors, close } = await openFarm(browser);
  try {
    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("roadside", { x: 300, y: 152 }));
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Map" }).click();
    const map = page.getByRole("dialog", { name: "The map" });
    await expect(map).toBeVisible();
    await expect(map.getByRole("heading", { name: "You are at Country Road" })).toBeVisible();
    await expect(map.locator(".sa-map-pin")).toHaveCount(1);
    // Only the close button is a button: nothing on the map travels anywhere.
    await expect(map.getByRole("button")).toHaveCount(1);
    await page.waitForTimeout(600);
    await shot(page, "05-map-on-the-road");
    await map.getByRole("button", { name: "Close the map" }).click();
    expect(await where(page)).toBe("roadside");
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("the civic block: the Gym and the Post Office are walked into and out of", async ({ browser }) => {
  test.setTimeout(180_000);
  const { page, errors, close } = await openFarm(browser);
  const place = (area: string, x: number, y: number) =>
    page.evaluate(([a, px, py]) => (window as unknown as Handle).__stackacres.scene.placeFarmer(a as string, { x: px as number, y: py as number }), [area, x, y]);
  try {
    await place("city", 166, 312);
    await page.waitForTimeout(800);
    await tapMap(page, 166, 250);
    const house = page.getByRole("dialog", { name: "Mabel's House" });
    await expect(house.getByRole("button", { name: /Buy for/ })).toBeDisabled();
    await house.getByText("Done").click();
    await place("city", 1300, 392);
    await page.waitForTimeout(1_500);
    await shot(page, "06-civic-row");
    // Both joystick and path walking call takeExit with the player's next position.
    const crossed = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.takeExit({ x: 1192, y: 356 }));
    expect(crossed).toBe(false);
    await tapMap(page, 1190, 336);                       // the Gym's door
    const repairs = page.getByRole("dialog", { name: "Community Gym" });
    await expect(repairs.getByText(/Closed until/)).toBeVisible();
    expect(await where(page)).toBe("city");
    await repairs.getByText("Done").click();
    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setRevival({ gym: 1, shelter: 1, grocery: 0, safety: 0 }));
    await tapMap(page, 1190, 336);
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("gym");
    await page.waitForTimeout(1_200);
    await shot(page, "07-gym");
    await tapMap(page, 200, 232);                        // out through the door at the bottom
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("city");
    await page.waitForTimeout(800);
    await place("city", 512, 228);
    await page.waitForTimeout(800);
    await tapMap(page, 512, 180);                        // the Post Office's doors
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("postoffice");
    await page.waitForTimeout(1_200);
    await shot(page, "08-post-office");
    await tapMap(page, 160, 170);
    await page.waitForTimeout(500);
    await tapMap(page, 160, 186);
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("city");
    await place("city", 1500, 392);
    await page.waitForTimeout(1_000);
    await shot(page, "09-fire-station");
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});
