import { readFileSync } from "node:fs";
import path from "node:path";
import { isHomesteadHoeableMapTile, isWildMapTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { expect, type APIRequestContext, type BrowserContext, type Page } from "./fixtures";

/**
 * Shared setup for the StackAcres specs: getting a guest in, opening a save and tapping the map.
 * Positions come from each area's own area.json, so a moved door or counter doesn't strand a spec.
 */

interface AreaProp { tag?: string; x: number; y: number; w: number; h: number }
interface AreaExit { to: string; x: number; y: number; w: number }
interface AreaFile { props: AreaProp[]; exits: AreaExit[] }

interface Handle {
  __stackacres: {
    scene: {
      clientPointFor: (x: number, y: number) => { x: number; y: number };
      placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
      setClock: (hour: number | null) => void;
      npcSprites: Map<string, { sprite: { x: number; y: number; visible: boolean } }>;
      travelling: boolean;
    };
  };
}

type Point = { x: number; y: number };

export const ADMIN_SECRET = "playwright-admin-secret";

/** Signs a request context in as the admin. */
export async function unlockAdmin(admin: APIRequestContext) {
  expect((await admin.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
}

/** Lets a profile into StackAcres. `admin` must already be signed in. */
export async function grantAccess(admin: APIRequestContext, profileId: string) {
  expect((await admin.post("/api/admin/stackacres-access", { data: { profileId, allowed: true } })).ok()).toBe(true);
}

/** Moves a profile's wallet from what it holds to exactly `gold`. */
export async function setGold(admin: APIRequestContext, profile: { id: string; goldBalance: number }, gold: number) {
  const delta = gold - profile.goldBalance;
  if (delta !== 0) expect((await admin.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta } })).ok()).toBe(true);
}

/** A new guest with StackAcres access and the first-visit tour already done. */
export async function admitGuest(context: BrowserContext): Promise<string> {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  return profile.id;
}

/** Past the title screen and into save 1, from a farm page that is already loading. */
export async function pickSaveOne(page: Page) {
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 30_000 });
}

/** Goes to the farm, opens save 1 and waits for the world. */
export async function enterFarm(page: Page, query = "") {
  await page.goto(`/games/stackacres${query}`);
  await pickSaveOne(page);
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

/** Opens save 1 and waits for the world. Ray's welcome is skipped unless the spec is about it. */
export async function openSave(page: Page, { welcomed = true, hour }: { welcomed?: boolean; hour?: number } = {}) {
  await page.addInitScript((skipWelcome) => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    if (skipWelcome) window.localStorage.setItem("sa-ray-welcomed", "1");
  }, welcomed);
  await enterFarm(page);
  if (hour !== undefined) await page.evaluate((h) => (window as unknown as Handle).__stackacres.scene.setClock(h), hour);
}

export async function standAt(page: Page, area: string, at: Point) {
  await page.evaluate(({ area, at }) => (window as unknown as Handle).__stackacres.scene.placeFarmer(area, at), { area, at });
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.travelling), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(300);
}

/** The follow camera and room fit must settle before a map point becomes a pointer event. */
export async function worldPoint(page: Page, at: Point): Promise<Point> {
  const read = () => page.evaluate((to) => (window as unknown as Handle).__stackacres.scene.clientPointFor(to.x, to.y), at);
  let point = await read();
  await expect.poll(async () => {
    const next = await read();
    const distance = Math.hypot(next.x - point.x, next.y - point.y);
    point = next;
    return distance;
  }, { intervals: [100] }).toBeLessThan(0.5);
  return point;
}

export async function tapWorld(page: Page, at: Point) {
  const point = await page.evaluate((to) => (window as unknown as Handle).__stackacres.scene.clientPointFor(to.x, to.y), at);
  await page.mouse.click(point.x, point.y);
}

/** A setup click after moving between rooms; live gesture tests use the immediate tap above. */
export async function tapSettledWorld(page: Page, at: Point) {
  const point = await worldPoint(page, at);
  await page.mouse.click(point.x, point.y);
}

function areaFile(area: string): AreaFile {
  const file = path.join(process.cwd(), "public/stackacres-td/areas", area, "area.json");
  return JSON.parse(readFileSync(file, "utf8")) as AreaFile;
}

/** A spot on the front of a building, just above the doorway that leads to `to`. */
export function doorOf(area: string, to: string): Point {
  const exit = areaFile(area).exits.find((e) => e.to === to);
  if (!exit) throw new Error(`${area} has no way to ${to}`);
  return { x: exit.x + exit.w / 2, y: exit.y - 24 };
}

/** The middle of the first prop carrying this tag. Props are anchored at the bottom middle. */
export function propCentre(area: string, tag: string): Point {
  const prop = areaFile(area).props.find((p) => p.tag === tag);
  if (!prop) throw new Error(`${area} has no ${tag}`);
  return { x: prop.x, y: Math.round(prop.y - prop.h / 2) };
}

/** Stands the farmer at a counter and taps it. */
export async function tapCounter(page: Page, area: string, tag: string) {
  const at = propCentre(area, tag);
  await standAt(page, area, { x: at.x, y: at.y + 40 });
  await tapWorld(page, at);
}

/** Taps a City market stall Cora isn't standing beside, which opens her seed shop. */
export async function tapSeedStall(page: Page) {
  await standAt(page, "city", { x: 480, y: 620 });
  const cora = await page.evaluate(() => {
    const sprite = (window as unknown as Handle).__stackacres.scene.npcSprites.get("cora")?.sprite;
    return sprite?.visible ? { x: sprite.x, y: sprite.y } : null;
  });
  const stalls = ["stall:1", "stall:2", "stall:3"].map((tag) => propCentre("city", tag));
  const away = (at: Point) => (cora ? Math.hypot(cora.x - at.x, cora.y - at.y) : 0);
  const stall = stalls.sort((a, b) => away(b) - away(a))[0]!;
  await standAt(page, "city", { x: stall.x, y: stall.y + 40 });
  await tapWorld(page, stall);
}

/** A row of bare yard grass by the current map rules, as Homestead map tiles, nearest to `near`. */
export function grassRun(length: number, near = { tx: 29, ty: 25 }): { tx: number; ty: number }[] {
  let best: { tx: number; ty: number } | null = null;
  const off = (at: { tx: number; ty: number }) => Math.hypot(at.tx - near.tx, at.ty - near.ty);
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
    for (let tx = 0; tx + length <= HOMESTEAD_MAP_WIDTH; tx++) {
      const clear = Array.from({ length }, (_, dx) => isHomesteadHoeableMapTile(tx + dx, ty) && !isWildMapTile(tx + dx, ty));
      if (clear.every(Boolean) && (!best || off({ tx, ty }) < off(best))) best = { tx, ty };
    }
  }
  if (!best) throw new Error(`no ${length} bare yard squares in a row on the Homestead`);
  const start = best;
  return Array.from({ length }, (_, dx) => ({ tx: start.tx + dx, ty: start.ty }));
}

/** A new guest let in by a separate admin, with exactly this much Gold. */
export async function admitWithGold(context: BrowserContext, admin: APIRequestContext, gold: number): Promise<string> {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };
  await grantAccess(admin, profile.id);
  await setGold(admin, profile, gold);
  return profile.id;
}

/** Closes Ray's welcome, however many cards it is. */
export async function dismissRay(page: Page) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const welcome = page.locator(".profile-overlay .sa-cta");
    if ((await welcome.count()) === 0) return;
    await welcome.first().click();
    await page.waitForTimeout(300);
  }
}

/** Stable order/board for payout acceptance. Only the gated in-memory dev server accepts this. */
export async function farmFixture(context: BrowserContext, fixture: "flour-contract" | "chop-board") {
  const adminCookies = (await context.cookies()).filter((cookie) => cookie.path === "/api/admin");
  await context.addCookies(adminCookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
  const response = await context.request.post("/api/dev/stackacres-fixture", { data: { fixture } });
  expect(response.ok(), `fixture ${fixture}: ${response.status()} ${await response.text()}`).toBe(true);
}
