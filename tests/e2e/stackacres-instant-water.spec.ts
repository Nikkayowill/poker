import { mapToSoilTile } from "../../lib/stackacres/hoeable";
import { admitWithWeather, expect, test, type APIRequestContext, type BrowserContext, type Page } from "./fixtures";
import { dismissRay, enterFarm, setGold, unlockAdmin } from "./farm";

interface SceneUnit {
  id: string;
  stock: string;
  seed?: boolean;
  state: string;
}

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    isWalking: () => boolean;
    soilTiles: () => unknown[];
  };
}

const BED_TILE = mapToSoilTile(26, 35);
const YARD_START = { x: 26 * 16 + 8, y: 34 * 16 + 8 };
const LANDSCAPE_PHONE = { width: 844, height: 390 };
const SERVER_DELAY_MS = 8_000;
const INSTANT_MS = 1500;

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const profile = await admitWithWeather(context, admin);
  await setGold(admin, profile, 400_000);
}

const carrots = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __stackacres: { scene: { units: SceneUnit[] } } }).__stackacres.scene.units.filter(
      (unit) => unit.stock === "carrot",
    ),
  );

type Browser = Parameters<Parameters<typeof test>[2]>[0]["browser"];

const farmAction = async (context: BrowserContext, data: Record<string, unknown>) => {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `setup ${String(data.action)} failed`).toBe(true);
};

async function openSlowFarm(browser: Browser, before: (context: BrowserContext) => Promise<void> = async () => {}) {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: LANDSCAPE_PHONE,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  await unlockAdmin(adminContext.request);
  await admitFarmer(farmerContext, adminContext.request);
  await farmAction(farmerContext, { action: "place-machine", kind: "stew_pot" });
  await farmAction(farmerContext, { action: "buy-seed", crop: "carrot", quantity: 2 });
  await before(farmerContext);

  const page = await farmerContext.newPage();
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    HTMLMediaElement.prototype.pause = () => {};
  });
  await enterFarm(page);
  await page.waitForTimeout(3_000);
  await dismissRay(page);

  const answered: string[] = [];
  await page.route("**/api/stackacres/actions", async (route) => {
    const request = route.request();
    await new Promise((resolve) => setTimeout(resolve, SERVER_DELAY_MS));
    const headers = { ...request.headers() };
    delete headers.origin;
    const response = await farmerContext.request.post(request.url(), {
      headers,
      data: request.postData() ?? "",
    });
    answered.push(`${JSON.parse(request.postData() ?? "{}").action}:${response.status()}`);
    await route.fulfill({ response });
  });

  await page.evaluate(
    (gate) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.placeFarmer("homestead", gate),
    YARD_START,
  );
  await page.waitForTimeout(300);
  await dismissRay(page);
  await page.evaluate(async () => {
    const scene = (window as unknown as { __stackacres: { scene: { setStick: (p: { x: number; y: number } | null) => void } } }).__stackacres.scene;
    scene.setStick({ x: 0, y: 1 });
    await new Promise((resolve) => setTimeout(resolve, 120));
    scene.setStick(null);
  });
  await page.waitForTimeout(200);

  const close = async () => {
    for (const open of farmerContext.pages()) await open.unrouteAll({ behavior: "ignoreErrors" });
    await farmerContext.close();
    await adminContext.close();
  };
  return { page, answered, close, useKey: page.locator(".sa-use-key") };
}

const expectCarrotSoon = (page: Page, match: (unit: SceneUnit) => boolean) =>
  expect
    .poll(async () => (await carrots(page)).filter(match).length, { timeout: INSTANT_MS, intervals: [50] })
    .toBe(1);

test("an established crop watered on a slow server turns the moment the can is used, and stays", async ({
  browser,
}) => {
  const farm = await openSlowFarm(browser, async (context) => {
    await farmAction(context, { action: "place-soil-tile", tx: BED_TILE.tx, ty: BED_TILE.ty });
    await farmAction(context, { action: "stock", stock: "carrot", tx: BED_TILE.tx, ty: BED_TILE.ty });
  });
  try {
    const { page, answered, useKey } = farm;
    const [planted] = await carrots(page);
    expect(planted, "the carrot sown over the API is not on the map").toBeDefined();
    expect(planted.id.startsWith("sa-optimistic")).toBe(false);
    expect(planted.seed).toBe(true);

    await expect(useKey).not.toHaveClass(/is-away/);
    await useKey.click();
    await expectCarrotSoon(page, (unit) => unit.id === planted.id && unit.seed === false);
    expect(answered).toEqual([]);

    await expect.poll(() => answered, { timeout: SERVER_DELAY_MS * 3 }).toEqual(["water:200"]);
    await page.waitForTimeout(500);
    const settled = await carrots(page);
    expect(settled).toHaveLength(1);
    expect(settled[0].id).toBe(planted.id);
    expect(settled[0].seed).toBe(false);
    expect(settled[0].state).toBe("working");
  } finally {
    await farm.close();
  }
});

test("a bed hoed, sown and watered on a slow server changes the moment each press lands", async ({ browser }) => {
  const farm = await openSlowFarm(browser);
  try {
    const { page, answered, useKey } = farm;

    await expect(useKey).not.toHaveClass(/is-away/);
    const beds = await page.evaluate(
      () => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.soilTiles().length,
    );
    await useKey.click();
    await page.waitForFunction(
      (was) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.soilTiles().length > was,
      beds,
      { timeout: INSTANT_MS },
    );

    const wheel = page.locator(".sa-seed-wheel");
    await page.waitForTimeout(300);
    if (await wheel.isVisible()) {
      await wheel.locator(".sa-gel-token").first().click();
      await expect(wheel).toHaveCount(0);
    }
    await useKey.click();
    await expectCarrotSoon(page, (unit) => unit.seed === true);

    await useKey.click();
    await expectCarrotSoon(page, (unit) => unit.seed === false);
    expect(answered.filter((line) => !line.startsWith("place-soil-tile"))).toEqual([]);

    await expect
      .poll(() => answered.length, { timeout: SERVER_DELAY_MS * 5 })
      .toBeGreaterThanOrEqual(3);
    expect(answered).toEqual(
      expect.arrayContaining(["place-soil-tile:200", "stock:200", "water:200"]),
    );
    await page.waitForTimeout(500);
    const settled = await carrots(page);
    expect(settled).toHaveLength(1);
    expect(settled[0].id.startsWith("sa-optimistic")).toBe(false);
    expect(settled[0].seed).toBe(false);
    expect(settled[0].state).toBe("working");
  } finally {
    await farm.close();
  }
});
