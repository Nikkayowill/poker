import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, gameHourAt, growDayAt } from "@/lib/stackacres/clock";
import { admitWithWeather, expect, test, type Browser, type BrowserContext, type FarmWeather, type Page } from "./fixtures";
import { enterFarm, faceDown, setGold, standAt, tapCounter, tapWorld, unlockAdmin } from "./farm";

const YARD_START = { x: 504, y: 472 };
const BED_TILE = { tx: -1, ty: 8 };
const BEDSIDE = { x: 264, y: 84 };
const BED = { x: 256, y: 54 };
const WATER_HELD_MS = 9_000;

interface Handle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setStick: (p: { x: number; y: number } | null) => void;
  };
}
interface Farm {
  units: { id: string; state: string; daysGrown: number; wateredDay: number | null }[];
  clock: { offsetMs: number; serverNowMs: number };
}

const read = async (context: BrowserContext) => (await (await context.request.get("/api/stackacres")).json()) as Farm;
const act = async (context: BrowserContext, data: Record<string, unknown>) => {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `${String(data.action)}: ${response.status()} ${await response.text()}`).toBe(true);
};

async function farmAt(browser: Browser, hour: number, weather: (w: FarmWeather) => boolean) {
  const admin = await browser.newContext();
  const context = await browser.newContext({ viewport: { width: 932, height: 430 } });
  await unlockAdmin(admin.request);
  await admitWithWeather(context, admin.request, weather);
  await act(context, { action: "claim-starter-seeds" });
  await act(context, { action: "place-soil-tile", ...BED_TILE });
  await act(context, { action: "stock", stock: "radish", ...BED_TILE });

  const cookies = (await admin.cookies()).filter((cookie) => cookie.path === "/api/admin");
  await context.addCookies(cookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
  const chrono = await context.request.get("/api/dev/chrono-delorean");
  test.skip(!chrono.ok(), "Start the server with CHRONO_DELOREAN_MODE=1 to move its clock");
  const { clock } = await read(context);
  const ahead = (hour - gameHourAt(clock.serverNowMs, clock.offsetMs)) * STACKACRES_HOUR_MS;
  const deltaMs = Math.round(ahead < 0 ? ahead + STACKACRES_DAY_MS : ahead);
  expect((await context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs } })).ok()).toBe(true);

  const page = await context.newPage();
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await enterFarm(page);
  await page.waitForTimeout(1500);
  return { context, page, close: async () => { await context.close(); await admin.close(); } };
}

const place = (page: Page, area: string, at: { x: number; y: number }) =>
  page.evaluate(
    ([where, spot]) => (window as unknown as { __stackacres: Handle }).__stackacres.scene.placeFarmer(where, spot),
    [area, at] as const,
  );

test("rain that starts at 6 AM waters the crops of a farmer who stayed up", async ({ browser }) => {
  const farm = await farmAt(browser, 5, (w) => !w.today && w.tomorrow);
  try {
    const rain = farm.page.getByRole("status", { name: "Rainy day" });
    await expect(farm.page.locator(".sa-clock")).toHaveText(/[45]:\d0 AM/);
    await expect(rain).toHaveCount(0);
    expect((await read(farm.context)).units[0].state).toBe("dry");

    await expect(rain).toBeVisible({ timeout: 80_000 });
    await expect(rain).toHaveCount(0, { timeout: 6000 });
    await expect.poll(async () => {
      const { units, clock } = await read(farm.context);
      return units[0].wateredDay === growDayAt(clock.serverNowMs, clock.offsetMs);
    }).toBe(true);
  } finally {
    await farm.close();
  }
});

test("a watering still on its way at bedtime counts for the night, and the summary shows the ripe crop", async ({ browser }) => {
  const farm = await farmAt(browser, 19, (w) => !w.today && !w.tomorrow);
  const { page, context } = farm;
  try {
    const order: string[] = [];
    await page.route("**/api/stackacres/actions", async (route) => {
      const request = route.request();
      const { action } = JSON.parse(request.postData() ?? "{}") as { action: string };
      if (action === "water") await new Promise((resolve) => setTimeout(resolve, WATER_HELD_MS));
      const headers = { ...request.headers() };
      delete headers.origin;
      const response = await context.request.post(request.url(), { headers, data: request.postData() ?? "" });
      if (action === "water" || action === "sleep") order.push(`${action}:${response.status()}`);
      await route.fulfill({ response });
    });

    await place(page, "homestead", YARD_START);
    await page.waitForTimeout(300);
    await faceDown(page);
    const use = page.locator(".sa-use-key");
    await expect(use).not.toHaveClass(/is-away/);
    await page.keyboard.press("e");

    await place(page, "farmhouse", BEDSIDE);
    await page.waitForTimeout(800);
    const bed = await page.evaluate((at) => (window as unknown as { __stackacres: Handle }).__stackacres.scene.clientPointFor(at.x, at.y), BED);
    await page.mouse.click(bed.x, bed.y);
    await page.getByRole("dialog", { name: "Go to sleep?" }).getByRole("button", { name: "Sleep", exact: true }).click();
    expect(order, "the watering is still on its way").toEqual([]);

    const summary = page.getByRole("dialog", { name: "Good night, farmer" });
    await expect(summary).toBeVisible({ timeout: WATER_HELD_MS + 15_000 });
    expect(order).toEqual(["water:200", "sleep:200"]);
    await expect(summary.locator(".sa-day-summary-line", { hasText: "Crops ready to harvest" }).locator("strong")).toHaveText("1");
    expect((await read(context)).units[0]).toMatchObject({ state: "ready", daysGrown: 1 });
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await farm.close();
  }
});

test("a day spent building reads as Gold put into the farm, not as a loss", async ({ browser }) => {
  const farm = await farmAt(browser, 19, () => true);
  const { page, context } = farm;
  try {
    await unlockAdmin(context.request);
    const { profile } = (await (await context.request.get("/api/stackacres")).json()) as { profile: { id: string; goldBalance: number } };
    await setGold(context.request, profile, 9_000);
    for (const item of ["wood", "stone"]) {
      expect((await context.request.post("/api/admin/stackacres-items", { data: { profileId: profile.id, item, delta: 90 } })).ok()).toBe(true);
    }
    await enterFarm(page);
    await page.waitForTimeout(1500);
    await tapCounter(page, "farmhouse", "farmhouse");
    const house = page.getByRole("dialog", { name: "Your House" });
    await house.locator(".sa-kitchen-card", { has: page.getByRole("heading", { name: "Kitchen Counter", exact: true }) }).getByRole("button", { name: /Build/ }).click();
    const milestone = page.getByRole("dialog", { name: "Fresh Greens" });
    await expect(milestone).toBeVisible({ timeout: 10_000 });
    await milestone.getByRole("button", { name: "Thanks, Ray" }).click();
    await expect(milestone).toHaveCount(0);
    if (await house.count()) await house.getByRole("button", { name: "Close" }).click();

    // A page reloaded before bed still knows what the day was spent on.
    await enterFarm(page);
    await page.waitForTimeout(1500);

    await standAt(page, "farmhouse", BEDSIDE);
    await page.waitForTimeout(800);
    await tapWorld(page, BED);
    await page.getByRole("dialog", { name: "Go to sleep?" }).getByRole("button", { name: "Sleep", exact: true }).click();
    const summary = page.getByRole("dialog", { name: "Good night, farmer" });
    await expect(summary.locator(".sa-day-summary-line", { hasText: "Built" }).locator("strong")).toHaveText("Kitchen Counter", { timeout: 15_000 });
    await expect(summary).toContainText("Gold put into the farm");
    await expect(summary.locator(".is-negative")).toHaveCount(0);
  } finally {
    await farm.close();
  }
});
