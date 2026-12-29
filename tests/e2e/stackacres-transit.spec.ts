import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "./fixtures";
import { doorOf, enterFarm, grantAccess, unlockAdmin } from "./farm";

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
  await grantAccess(admin, profile.id);
}

async function openFarm(browser: Browser): Promise<{ page: Page; errors: string[]; close: () => Promise<void> }> {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const close = async () => {
    await farmerContext.close();
    await adminContext.close();
  };
  await unlockAdmin(adminContext.request);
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
    }
  });
  await enterFarm(page);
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

    await page.waitForTimeout(1_500);
    expect(await where(page)).toBe("roadside");

    await tapMap(page, 300, 152);
    await page.waitForTimeout(2_500);
    await shot(page, "03-country-road-middle");
    await tapMap(page, 120, 152);
    await page.waitForTimeout(3_500);
    await tapMap(page, 4, 152);
    await expect.poll(() => where(page), { timeout: 40_000 }).toBe("city");
    await page.waitForTimeout(1_500);
    await shot(page, "04-town-square-arrival");

    const pos = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.pos);
    await tapMap(page, doorOf("city", "roadside").x, pos.y);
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
    await place("city", 240, 1232);
    await page.waitForTimeout(800);
    await tapMap(page, 240, 1176);
    const house = page.getByRole("dialog", { name: "Mabel's House" });
    await expect(house.getByRole("button", { name: /Buy for/ })).toBeDisabled();
    await house.getByText("Done").click();
    await place("city", 1628, 1068);
    await page.waitForTimeout(1_500);
    await shot(page, "06-civic-row");
    const crossed = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.takeExit({ x: 1600, y: 1028 }));
    expect(crossed).toBe(false);
    await tapMap(page, 1600, 1008);
    const repairs = page.getByRole("dialog", { name: "Community Gym" });
    await expect(repairs.getByText(/Closed until/)).toBeVisible();
    expect(await where(page)).toBe("city");
    await repairs.getByText("Done").click();
    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setRevival({ gym: 1, shelter: 1, grocery: 0, safety: 0 }));
    await tapMap(page, 1600, 1008);
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("gym");
    await page.waitForTimeout(1_200);
    await shot(page, "07-gym");
    await tapMap(page, 200, 232);
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("city");
    await page.waitForTimeout(800);
    await place("city", 1360, 344);
    await page.waitForTimeout(800);
    await tapMap(page, 1360, 304);
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("postoffice");
    await page.waitForTimeout(1_200);
    await shot(page, "08-post-office");
    await tapMap(page, 160, 170);
    await page.waitForTimeout(500);
    await tapMap(page, 160, 186);
    await expect.poll(() => where(page), { timeout: 30_000 }).toBe("city");
    await place("city", 1744, 1476);
    await page.waitForTimeout(1_000);
    await shot(page, "09-fire-station");
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});
