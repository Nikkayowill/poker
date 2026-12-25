import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "./fixtures";
import { dismissRay, grassRun } from "./farm";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";

/**
 * Harvesting and hoeing on a slow server, where the answers come back in the
 * order the requests went out and each one was read before the next write.
 *
 * Two things used to go wrong. A crop that had ripened on screen since the last
 * answer was still "working" in the list the harvest guess read, so the pull
 * played and the crop stayed in the ground until the server answered. And an
 * answer that was read before a sibling's write painted the whole farm over the
 * screen, so a bed hoed a moment ago flicked back to grass until its own answer
 * put it back.
 */

interface SceneUnit {
  id: string;
  stock: string;
  state: string;
}

interface TopdownHandle {
  scene: {
    units: SceneUnit[];
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    farmerTile: () => { tx: number; ty: number };
    isWalking: () => boolean;
    soilTiles: () => { tx: number; ty: number }[];
  };
}

// Four grass squares in a row by the current map: he sets off from the first and stops on the
// second, the bed is the third and the fourth is hoed after it.
const [FROM, STAND, BED] = grassRun(4, { tx: 40, ty: 32 }) as { tx: number; ty: number }[] as [
  { tx: number; ty: number }, { tx: number; ty: number }, { tx: number; ty: number },
];
const BARE_BED = { x: BED.tx * 16 + 8, y: BED.ty * 16 + 8 };
const HARVEST_WALK_START = { x: FROM.tx * 16 + 8, y: BARE_BED.y };
const YARD_START = { x: BARE_BED.x, y: BARE_BED.y + 32 };
const BED_TILE = mapToSoilTile(BED.tx, BED.ty);
const ADMIN_SECRET = "playwright-admin-secret";
const LANDSCAPE_PHONE = { width: 844, height: 390 };
/** Long, because every step of this harness is slow on a busy machine and the
 *  checks below need the answers still out while they run. Under the 12s a
 *  single attempt gets (lib/stackacres/action-retry.ts), or the page retries. */
const SERVER_DELAY_MS = 9_000;
/** A tap walks him the last step to the crop first, so a pick gets longer than a
 *  Use press, but still well inside the held answer. */
const BEFORE_ANSWER_MS = 6_000;
/** Wheat ripens after four 15-minute growing days without water. */
const WHEAT_RIPENS_MS = 61 * 60 * 1000;

const handle = (page: Page) =>
  page.evaluate(() => {
    const scene = (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene;
    return { units: scene.units.map((u) => ({ id: u.id, stock: u.stock, state: u.state })), beds: scene.soilTiles() };
  });

const farmAction = async (context: BrowserContext, data: Record<string, unknown>) => {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `setup ${String(data.action)}: ${response.status()} ${await response.text()}`).toBe(true);
};

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };
  expect((await admin.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
  const topped = await admin.post("/api/admin/gold/adjust", {
    data: { profileId: profile.id, delta: 400_000 - profile.goldBalance },
  });
  expect(topped.ok()).toBe(true);
  return profile.id;
}

type Browser = Parameters<Parameters<typeof test>[2]>[0]["browser"];

/** A farmer beside BARE_BED with a wheat seed sown on it, every farm action
 *  from the page held for SERVER_DELAY_MS. */
async function openSlowFarmWithWheat(browser: Browser) {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: LANDSCAPE_PHONE,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  expect((await adminContext.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
  const profileId = await admitFarmer(farmerContext, adminContext.request);
  // Wheat needs no water, so the crop's whole wait is the clock. The Mill is what opens its seed.
  expect(
    (await adminContext.request.post("/api/admin/stackacres-items", { data: { profileId, item: "wood", delta: 15 } })).ok(),
  ).toBe(true);
  await farmAction(farmerContext, { action: "place-machine", kind: "mill" });
  await farmAction(farmerContext, { action: "buy-seed", crop: "wheat", quantity: 2 });
  await farmAction(farmerContext, { action: "place-soil-tile", tx: BED_TILE.tx, ty: BED_TILE.ty });
  await farmAction(farmerContext, { action: "stock", stock: "wheat", tx: BED_TILE.tx, ty: BED_TILE.ty });
  const state = (await (await farmerContext.request.get("/api/stackacres")).json()) as { units: SceneUnit[] };
  const wheat = state.units.find((u) => u.stock === "wheat");
  expect(wheat, "setup wheat missing").toBeDefined();

  // The server's clock is shifted per session, through the dev route, which wants the admin cookie on its own path.
  expect((await farmerContext.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
  const adminCookies = (await farmerContext.cookies()).filter((cookie) => cookie.path === "/api/admin");
  await farmerContext.addCookies(adminCookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
  const chrono = await farmerContext.request.get("/api/dev/chrono-delorean");
  test.skip(!chrono.ok(), "Start the server with CHRONO_DELOREAN_MODE=1 to move its clock");

  const page = await farmerContext.newPage();
  // Installed before the page loads so its own clock can be moved later.
  await page.clock.install();
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    HTMLMediaElement.prototype.pause = () => {};
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 15_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(3_000);
  await dismissRay(page);

  const answered: string[] = [];
  await page.route("**/api/stackacres/actions", async (route) => {
    const request = route.request();
    const { action } = JSON.parse(request.postData() ?? "{}");
    // Advancing the farm clock can also settle a departing bus. Only hold the field actions under test.
    if (action !== "collect" && action !== "place-soil-tile") {
      await route.continue();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, SERVER_DELAY_MS));
    const headers = { ...request.headers() };
    delete headers.origin;
    const response = await farmerContext.request.post(request.url(), { headers, data: request.postData() ?? "" });
    answered.push(`${action}:${response.status()}`);
    await route.fulfill({ response });
  });

  await page.evaluate(
    (gate) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.placeFarmer("homestead", gate),
    YARD_START,
  );
  await page.waitForTimeout(300);
  await dismissRay(page);

  const tap = async (at: { x: number; y: number }) => {
    const point = await page.evaluate(
      (p) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.clientPointFor(p.x, p.y),
      at,
    );
    await page.touchscreen.tap(point.x, point.y);
  };
  const tapAndArrive = async (at: { x: number; y: number }) => {
    await tap(at);
    await page.waitForFunction(
      () => !(window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.isWalking(),
      null,
      { timeout: 15_000 },
    );
  };

  const close = async () => {
    for (const open of farmerContext.pages()) await open.unrouteAll({ behavior: "ignoreErrors" });
    await farmerContext.close();
    await adminContext.close();
  };
  return {
    page,
    answered,
    close,
    cropId: wheat!.id,
    tap,
    tapAndArrive,
    /** Moves the server's clock and the page's own past the wheat's cycle. The last answer the
     *  page holds says "working", and by its own clock the crop is now ripe. */
    ripen: async () => {
      expect(
        (await farmerContext.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs: WHEAT_RIPENS_MS } })).ok(),
      ).toBe(true);
      await page.clock.fastForward(WHEAT_RIPENS_MS);
      await expect
        .poll(async () => (await handle(page)).units.find((u) => u.id === wheat!.id)?.state, {
          timeout: 10_000,
          intervals: [250],
        })
        .toBe("ready");
      answered.length = 0;
    },
  };
}

test("a ripe crop has no global harvest button and is picked after walking up to it", async ({ browser }) => {
  test.setTimeout(240_000);
  const farm = await openSlowFarmWithWheat(browser);
  try {
    const { page, answered, cropId, tap, ripen } = farm;
    // Ripe by the page's own clock; the last answer the page had said "working".
    await ripen();
    await expect(page.getByRole("button", { name: /^Bring in/i })).toHaveCount(0);
    await page.evaluate(
      (start) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.placeFarmer("homestead", start),
      HARVEST_WALK_START,
    );

    // The crop stays in the ground while he walks to the side of the bed.
    await tap(BARE_BED);
    await page.waitForFunction(() => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.isWalking());
    expect((await handle(page)).units.find((unit) => unit.id === cropId)?.state).toBe("ready");
    await expect
      .poll(async () => (await handle(page)).units.some((u) => u.id === cropId), { timeout: BEFORE_ANSWER_MS, intervals: [50] })
      .toBe(false);
    expect(await page.evaluate(() => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.farmerTile()))
      .toEqual(STAND);
    expect(answered).toEqual([]);

    await expect.poll(() => answered, { timeout: SERVER_DELAY_MS * 3 }).toEqual(["collect:200"]);
    await page.waitForTimeout(500);
    expect((await handle(page)).units.some((u) => u.id === cropId)).toBe(false);
  } finally {
    await farm.close();
  }
});

test("a bed hoed while an older answer is still out never flicks back to grass", async ({ browser }) => {
  test.setTimeout(240_000);
  const farm = await openSlowFarmWithWheat(browser);
  try {
    const { page, answered, tap, ripen } = farm;
    await ripen();

    // Pick the wheat: its answer is read on the server before the hoe below
    // is written, so it comes back without the new bed in it.
    const t0 = Date.now();
    const marks: string[] = [];
    const mark = (what: string) => marks.push(`${what} +${Date.now() - t0}ms answered=${answered.join("|")}`);
    await tap(BARE_BED);
    await expect.poll(async () => (await handle(page)).units.length, { timeout: BEFORE_ANSWER_MS }).toBe(0);
    mark("picked");

    // Then hoe the square beside it.
    const before = (await handle(page)).beds.length;
    mark("next square");
    await tap({ x: BARE_BED.x + 16, y: BARE_BED.y });
    mark("tapped");
    await expect
      .poll(async () => (await handle(page)).beds.length, { timeout: BEFORE_ANSWER_MS, intervals: [50] })
      .toBe(before + 1);
    mark("bed shown");
    // The pick's answer is still out, so it has yet to land on this bed.
    expect(answered, marks.join("\n")).toEqual([]);

    // Watch the beds through both answers: never fewer than that.
    let fewest = before + 1;
    while (answered.length < 2) {
      fewest = Math.min(fewest, (await handle(page)).beds.length);
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(500);
    fewest = Math.min(fewest, (await handle(page)).beds.length);
    expect(answered).toEqual(["collect:200", "place-soil-tile:200"]);
    expect(fewest).toBe(before + 1);
    expect((await handle(page)).beds.length).toBe(before + 1);
  } finally {
    await farm.close();
  }
});

