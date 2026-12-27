import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "./fixtures";
import { dismissRay, enterFarm, grantAccess, unlockAdmin } from "./farm";

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    isWalking: () => boolean;
    cameraState: () => { zoom: number; following: boolean; centre: { x: number; y: number } };
  };
}

const YARD_START = { x: 504, y: 472 };
const FRONT_TILE = { tx: -1, ty: 8 };

const LANDSCAPE_PHONE = { width: 844, height: 390 };

async function admitFarmer(context: BrowserContext, admin: APIRequestContext, gold: number) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };
  await grantAccess(admin, profile.id);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) {
    const topped = await admin.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta } });
    expect(topped.ok()).toBe(true);
  }
  return profile.id;
}

async function faceDown(page: Page) {
  await page.evaluate(async () => {
    const scene = (window as unknown as { __stackacres: { scene: { setStick: (p: { x: number; y: number } | null) => void } } }).__stackacres.scene;
    scene.setStick({ x: 0, y: 1 });
    await new Promise((resolve) => setTimeout(resolve, 120));
    scene.setStick(null);
  });
  await page.waitForTimeout(200);
}

async function openKit(page: Page) {
  if (await page.locator(".sa-toolbelt").isVisible()) return;
  await page.locator(".sa-kit-key").click({ delay: 600 });
  await expect(page.locator(".sa-toolbelt")).toBeVisible();
}

const HARNESS_ORIGIN_403 = /403 \(Forbidden\)/;

async function openFarm(context: BrowserContext) {
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    HTMLMediaElement.prototype.pause = () => {};
  });
  await enterFarm(page);
  await page.waitForTimeout(3_000);
  await dismissRay(page);
  await installProbe(page);
  return { page, errors };
}

async function installProbe(page: Page) {
  await page.evaluate(() => {
    const win = window as unknown as {
      __stackacres: TopdownHandle;
      __probe: () => {
        zoom: number;
        following: boolean;
        centre: { x: number; y: number };
        walking: boolean;
        beds: number;
      };
    };
    win.__probe = () => {
      const scene = win.__stackacres.scene as TopdownHandle["scene"] & { soilTiles: () => unknown[] };
      const camera = scene.cameraState();
      return { ...camera, walking: scene.isWalking(), beds: scene.soilTiles().length };
    };
  });
}

const probe = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __probe: () => {
            zoom: number;
            following: boolean;
            centre: { x: number; y: number };
            walking: boolean;
            beds: number;
          };
        }
      ).__probe(),
  );

test("a one-finger drag pans the map instead of walking the farmer, and a pinch lands on a whole zoom", async ({
  browser,
}) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: LANDSCAPE_PHONE,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  try {
    await unlockAdmin(adminContext.request);
    await admitFarmer(farmerContext, adminContext.request, 400_000);

    const { page, errors } = await openFarm(farmerContext);
    const client = await page.context().newCDPSession(page);
    const touch = async (
      type: "touchStart" | "touchMove" | "touchEnd",
      points: { x: number; y: number }[],
    ) => {
      await client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    };

    const before = await probe(page);
    const mid = { x: LANDSCAPE_PHONE.width / 2, y: LANDSCAPE_PHONE.height / 2 };
    await touch("touchStart", [mid]);
    for (let step = 1; step <= 10; step += 1) {
      await touch("touchMove", [{ x: mid.x - step * 8, y: mid.y - step * 4 }]);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd", []);
    await page.waitForTimeout(200);

    const panned = await probe(page);
    expect(panned.following).toBe(false);
    expect(panned.walking).toBe(false);
    expect(Math.hypot(panned.centre.x - before.centre.x, panned.centre.y - before.centre.y)).toBeGreaterThan(4);

    const left = { x: mid.x - 60, y: mid.y };
    const right = { x: mid.x + 60, y: mid.y };
    await touch("touchStart", [left, right]);
    for (let step = 1; step <= 10; step += 1) {
      await touch("touchMove", [
        { x: left.x - step * 6, y: left.y },
        { x: right.x + step * 6, y: right.y },
      ]);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd", []);
    await page.waitForFunction(
      () => Number.isInteger((window as unknown as { __probe: () => { zoom: number } }).__probe().zoom),
      null,
      { timeout: 5_000 },
    );
    const settled = await probe(page);
    expect(Number.isInteger(settled.zoom)).toBe(true);
    expect(settled.zoom).toBeGreaterThanOrEqual(1);

    const stick = page.locator(".sa-joystick");
    await expect(stick).toBeVisible();
    const box = await stick.boundingBox();
    expect(box).not.toBeNull();
    await touch("touchStart", [{ x: box!.x + box!.width * 0.82, y: box!.y + box!.height / 2 }]);
    await page.waitForTimeout(600);
    await touch("touchEnd", []);
    await page.waitForFunction(
      () => (window as unknown as { __probe: () => { following: boolean } }).__probe().following,
      null,
      { timeout: 5_000 },
    );

    expect(errors).toEqual([]);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("the seed pouch holds the seed you have, opens the wheel on a second press, and a plain tap picks the crop", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: LANDSCAPE_PHONE,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  try {
    await unlockAdmin(adminContext.request);
    await admitFarmer(farmerContext, adminContext.request, 400_000);

    const potted = await farmerContext.request.post("/api/stackacres/actions", {
      data: { action: "place-machine", kind: "stew_pot" },
    });
    expect(potted.ok(), "could not build the Stew Pot").toBe(true);
    const bought = await farmerContext.request.post("/api/stackacres/actions", {
      data: { action: "buy-seed", crop: "carrot", quantity: 1 },
    });
    expect(bought.ok(), "could not buy carrot seed").toBe(true);

    expect((await farmerContext.request.post("/api/stackacres/actions", {
      data: { action: "place-soil-tile", ...FRONT_TILE },
    })).ok()).toBe(true);
    const { page, errors } = await openFarm(farmerContext);
    await page.evaluate(
      (gate) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.placeFarmer("homestead", gate),
      YARD_START,
    );
    await faceDown(page);
    await openKit(page);

    const pouch = page.getByRole("radio", { name: /^Seed pouch/ });
    await expect(pouch).toBeVisible();
    await expect(pouch).toHaveAttribute("aria-label", /carrot/i);
    await pouch.click();
    await openKit(page);
    await expect(pouch).toHaveAttribute("aria-checked", "true");
    await pouch.click();

    const wheel = page.locator(".sa-seed-wheel");
    await expect(wheel).toBeVisible({ timeout: 10_000 });
    const carrot = wheel.locator(".sa-gel-token").first();
    await expect(carrot).toBeVisible();

    await carrot.click();
    await expect(wheel).toHaveCount(0);
    await openKit(page);
    await expect(pouch).toHaveAttribute("aria-checked", "true");
    await expect(pouch).toHaveAttribute("aria-label", /carrot/i);

    expect(errors).toEqual([]);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("the hoe breaks ground in front of the farmer from the Use key", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: LANDSCAPE_PHONE,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  try {
    await unlockAdmin(adminContext.request);
    await admitFarmer(farmerContext, adminContext.request, 400_000);

    const { page, errors } = await openFarm(farmerContext);

    await dismissRay(page);
    await page.evaluate(
      (gate) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.placeFarmer("homestead", gate),
      YARD_START,
    );
    await page.waitForTimeout(300);
    await dismissRay(page);
    await faceDown(page);

    await expect(page.locator(".sa-use-key")).not.toHaveClass(/is-away/);

    const soilBefore = (await probe(page)).beds;
    const sent = page.waitForRequest(
      (request) =>
        request.url().includes("/api/stackacres/actions") &&
        request.method() === "POST" &&
        (request.postData() ?? "").includes("place-soil-tile"),
      { timeout: 10_000 },
    );
    await page.locator(".sa-use-key").click();
    await sent;
    await page.waitForFunction(
      (was) => (window as unknown as { __probe: () => { beds: number } }).__probe().beds > was,
      soilBefore,
      { timeout: 10_000 },
    );

    expect(errors.filter((line) => !HARNESS_ORIGIN_403.test(line))).toEqual([]);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
