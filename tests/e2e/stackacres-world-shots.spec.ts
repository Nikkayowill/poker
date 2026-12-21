import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "./fixtures";

/**
 * Gameplay screenshots of every StackAcres area, for judging the world art.
 *
 * It is skipped unless STACKACRES_SHOTS names the run (for example
 * STACKACRES_SHOTS=phase0-baseline), so the normal suite never pays for it.
 * Pictures and measurements land in artifacts/screenshots/world/<run>/, which git ignores.
 * Each picture is the real page: the map, the HUD and the touch controls together.
 */

const RUN = process.env.STACKACRES_SHOTS ?? "";
const ADMIN_SECRET = "playwright-admin-secret";
const OUT = path.join(process.cwd(), "artifacts", "screenshots", "world", RUN || "unset");

const VIEWPORTS = [
  { name: "phone", width: 844, height: 390, dpr: 3, touch: true },
  { name: "small-phone", width: 667, height: 375, dpr: 2, touch: true },
  { name: "desktop", width: 1440, height: 900, dpr: 1, touch: false },
] as const;

const HOURS = [6, 12, 18, 23];
const AREAS = ["homestead", "city", "roadside", "empire", "thicket", "barn", "workshop", "farmhouse", "grocery", "lounge", "gym", "postoffice"] as const;

interface Point {
  x: number;
  y: number;
}

interface AreaProp {
  tag?: string;
  x: number;
  y: number;
}

interface AreaFile {
  width: number;
  height: number;
  tile: number;
  spawn: Point;
  props: AreaProp[];
}

interface Handle {
  scene: {
    placeFarmer: (area: string, at: Point) => Promise<void>;
    setClock: (hour: number | null) => void;
    cameras: { main: { zoom: number; width: number; height: number } };
  };
}

function readArea(area: string): AreaFile {
  const file = path.join(process.cwd(), "public", "stackacres-td", "areas", area, "area.json");
  return JSON.parse(readFileSync(file, "utf8")) as AreaFile;
}

/** Where to stand for a look at each landmark: just below its baseline, so it sits mid-screen above him. */
function stops(area: string): { name: string; at: Point }[] {
  const spec = readArea(area);
  const list = [{ name: "spawn", at: spec.spawn }];
  const wanted = new Set(["barn", "farmhouse", "workshop", "dock", "well", "signpost", "windmill", "paddock", "inn", "grocery", "bakery", "markethall", "chapel", "mill"]);
  const seen = new Set<string>();
  for (const prop of spec.props) {
    const tag = prop.tag?.split(":")[0];
    if (!tag || !wanted.has(tag) || seen.has(tag)) continue;
    seen.add(tag);
    list.push({ name: tag, at: { x: prop.x, y: prop.y + 36 } });
  }
  // Extra spots to look from, as JSON: {"empire": [["bridge", 624, 320]]}.
  const extra = JSON.parse(process.env.STACKACRES_SHOT_SPOTS ?? "{}") as Record<string, [string, number, number][]>;
  for (const [name, x, y] of extra[area] ?? []) list.push({ name, at: { x, y } });
  return list;
}

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };
  const granted = await admin.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } });
  expect(granted.ok()).toBe(true);
}

async function openFarm(browser: Browser, view: (typeof VIEWPORTS)[number]): Promise<{ page: Page; close: () => Promise<void> }> {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: { width: view.width, height: view.height },
    hasTouch: view.touch,
    isMobile: view.touch,
    deviceScaleFactor: view.dpr,
  });
  const close = async () => {
    await farmerContext.close();
    await adminContext.close();
  };
  const unlocked = await adminContext.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } });
  expect(unlocked.ok()).toBe(true);
  await admitFarmer(farmerContext, adminContext.request);

  const page = await farmerContext.newPage();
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
  return { page, close };
}

async function goTo(page: Page, area: string, at: Point, hour: number) {
  await page.evaluate(
    async ({ area: place, at: spot, hour: h }) => {
      const { scene } = (window as unknown as { __stackacres: Handle }).__stackacres;
      scene.setClock(h);
      await scene.placeFarmer(place, spot);
    },
    { area, at, hour },
  );
  // The camera eases onto him; give it time to rest so the picture is steady.
  await page.waitForTimeout(1_200);
}

test.describe("world screenshots", () => {
  test.skip(!RUN, "Set STACKACRES_SHOTS=<run name> to capture the world screenshots.");

  for (const view of VIEWPORTS) {
    test(`every area and landmark, ${view.name}`, async ({ browser }) => {
      test.setTimeout(900_000);
      mkdirSync(OUT, { recursive: true });
      const { page, close } = await openFarm(browser, view);
      // Anything the page throws goes next to the shots, so a blank or stuck picture comes with its reason.
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}\n${error.stack ?? ""}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text()}`);
      });
      const measured: Record<string, unknown> = {};
      try {
        // STACKACRES_SHOT_AREAS="city,empire" limits the run to those areas.
        const only = (process.env.STACKACRES_SHOT_AREAS ?? "").split(",").filter(Boolean);
        for (const area of AREAS.filter((each) => only.length === 0 || only.includes(each))) {
          const spec = readArea(area);
          for (const stop of stops(area)) {
            await goTo(page, area, stop.at, 12);
            const cam = await page.evaluate(() => {
              const { scene } = (window as unknown as { __stackacres: Handle }).__stackacres;
              const main = scene.cameras.main;
              return { zoom: main.zoom, width: main.width, height: main.height };
            });
            if (stop.name === "spawn") {
              measured[area] = {
                mapTiles: `${spec.width}x${spec.height}`,
                canvasPx: `${cam.width}x${cam.height}`,
                zoom: cam.zoom,
                tilesAcross: Number((cam.width / (cam.zoom * spec.tile)).toFixed(1)),
                tilesDown: Number((cam.height / (cam.zoom * spec.tile)).toFixed(1)),
              };
            }
            await page.screenshot({ path: path.join(OUT, `${view.name}-${area}-${stop.name}-noon.png`) });
            if (errors.length > 0) writeFileSync(path.join(OUT, `${view.name}-errors.txt`), errors.join("\n\n"));
          }
        }
        // Time of day, at the spawn of the first area asked for (the home yard by default).
        const timeArea = only[0] ?? "homestead";
        for (const hour of HOURS) {
          await goTo(page, timeArea, readArea(timeArea).spawn, hour);
          await page.screenshot({ path: path.join(OUT, `${view.name}-${timeArea}-spawn-h${String(hour).padStart(2, "0")}.png`) });
        }
        writeFileSync(path.join(OUT, `${view.name}-view.json`), JSON.stringify(measured, null, 2));
      } finally {
        await close();
      }
    });
  }
});
