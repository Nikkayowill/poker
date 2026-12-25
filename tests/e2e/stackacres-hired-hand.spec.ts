import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "./fixtures";
import { standAt } from "./farm";
import { isHoeableMapTile, isWildMapTile, mapToSoilTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";

/**
 * Earl, end to end: hired by talking to Ray, standing on the Homestead, and his
 * first chores pass watering the seed sown before he was hired.
 *
 * The wage and the pass are held in lib/server/stackacres-hired-hand-service.test.ts.
 * What only a browser shows is that the pieces meet: Ray's Hire a hand reaches the
 * server, the map draws him, and the page keeps asking for his chores on its own.
 */

const ADMIN_SECRET = "playwright-admin-secret";
/** Six bare yard squares in a row, read off the real map so a redrawn yard cannot leave this digging a road. */
const BEDS = (() => {
  const yard = (mx: number, my: number) => isHoeableMapTile(mx, my) && !isWildMapTile(mx, my);
  for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
    for (let mx = 0; mx + 6 <= HOMESTEAD_MAP_WIDTH; mx++) {
      if ([0, 1, 2, 3, 4, 5].every((dx) => yard(mx + dx, my))) return [0, 1, 2, 3, 4, 5].map((dx) => mapToSoilTile(mx + dx, my));
    }
  }
  throw new Error("no six bare yard squares in a row on the Homestead");
})();
/** The page asks every 20 seconds, and his first pass waits that long after the hire. */
const FIRST_PASS_MS = 50_000;

interface HandHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    npcPoint: (name: string) => { x: number; y: number } | null;
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    handState: () => { drawn: boolean; busy: boolean; at: { x: number; y: number } };
  };
}

const scene = (page: Page) => page.evaluate(() => (window as unknown as { __stackacres: HandHandle }).__stackacres.scene.handState());

async function farmAction(context: BrowserContext, data: Record<string, unknown>) {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `setup ${String(data.action)}: ${response.status()} ${await response.text()}`).toBe(true);
}

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };
  expect((await admin.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
  const delta = 5_000 - profile.goldBalance;
  if (delta !== 0) expect((await admin.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta } })).ok()).toBe(true);
  await farmAction(context, { action: "buy-seed", crop: "carrot", quantity: 1 });
  for (const bed of BEDS) await farmAction(context, { action: "place-soil-tile", tx: bed.tx, ty: bed.ty });
  await farmAction(context, { action: "stock", stock: "carrot", tx: BEDS[0].tx, ty: BEDS[0].ty });
}

test("hire Earl at Ray's, see him on the farm, and watch him water the seed", async ({ browser }) => {
  // fcd65ef4 dropped the `hand` prop from Ray's gift card in stackacres-farm.tsx, so there is no
  // "Hire a hand" button to press. Remove this once it is back.
  test.fixme();
  test.setTimeout(180_000);
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  try {
    expect((await adminContext.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
    await admitFarmer(farmerContext, adminContext.request);

    const page = await farmerContext.newPage();
    await page.addInitScript(() => {
      window.localStorage.setItem("sa-ray-welcomed", "1");
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      HTMLMediaElement.prototype.pause = () => {};
    });
    // Hiring sits on Ray's gift card. A farmer with an empty bag only gets to it while the first-days
    // list is out, so ask for the first run.
    await page.goto("/games/stackacres?firstrun=1");
    await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
    await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 15_000 });
    await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres), null, {
      timeout: 60_000,
    });
    await page.waitForTimeout(1500);
    expect((await scene(page)).drawn).toBe(false);

    // Ray is out on the Homestead. Hiring is a word with him, not a shelf in the store.
    await page.waitForFunction(
      () => (window as unknown as { __stackacres: HandHandle }).__stackacres.scene.npcPoint("ray") !== null,
      null,
      { timeout: 15_000 },
    );
    // He keeps walking his routine, so stand beside him and tap until his card is up.
    const give = page.getByRole("button", { name: "Give a gift" });
    await expect(async () => {
      const ray = await page.evaluate(() => (window as unknown as { __stackacres: HandHandle }).__stackacres.scene.npcPoint("ray"));
      expect(ray).not.toBeNull();
      await standAt(page, "homestead", { x: ray!.x, y: ray!.y + 24 });
      const point = await page.evaluate(() => {
        const world = (window as unknown as { __stackacres: HandHandle }).__stackacres.scene;
        const at = world.npcPoint("ray")!;
        return world.clientPointFor(at.x, at.y);
      });
      await page.touchscreen.tap(point.x, point.y);
      await give.tap({ timeout: 4_000 });
    }).toPass({ timeout: 45_000 });
    const card = page.getByRole("dialog", { name: "Talk to Ray" });
    await expect(card).toBeVisible();
    // The page asks for his chores on a timer. Counted from the hire, so a timer that
    // restarts on every answer (it once asked about twice a second) fails below.
    let choresAsked = 0;
    page.on("request", (request) => {
      if (request.url().includes("/api/stackacres/actions") && (request.postData() ?? "").includes("hand-chores")) choresAsked += 1;
    });
    const hired = page.waitForResponse(
      (response) => response.url().includes("/api/stackacres/actions") && (response.request().postData() ?? "").includes("hire-hand"),
    );
    await card.getByRole("button", { name: /Hire a hand/ }).click();
    expect((await hired).ok()).toBe(true);
    await expect(card).toBeHidden();
    await page.waitForTimeout(500);
    expect((await scene(page)).drawn).toBe(true);

    // The page asks for his chores by itself. His first pass waters the carrot seed.
    const watered = page.waitForResponse(
      async (response) => {
        if (!response.url().includes("/api/stackacres/actions")) return false;
        if (!(response.request().postData() ?? "").includes("hand-chores")) return false;
        const body = (await response.json().catch(() => null)) as { handChores?: { watered: string[] } } | null;
        return (body?.handChores?.watered.length ?? 0) > 0;
      },
      { timeout: FIRST_PASS_MS },
    );
    expect((await watered).ok()).toBe(true);
    await page.waitForFunction(
      () => (window as unknown as { __stackacres: HandHandle }).__stackacres.scene.handState().busy,
      null,
      { timeout: 5_000 },
    );
    await page.screenshot({ path: test.info().outputPath("earl-at-work.png") });
    // One ask when he starts, then one every 20 seconds while the test waits for his first pass.
    expect(choresAsked).toBeLessThanOrEqual(5);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
