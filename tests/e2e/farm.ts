import { composeHouse, STARTING_HOUSE_LAYOUT } from "@/lib/stackacres/house-layout";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isHomesteadHoeableMapTile, isWildMapTile } from "@/lib/stackacres/hoeable";
import { cropFieldObstacleKeys, yardObstaclePlacements } from "@/lib/stackacres/crop-field-obstacles";
import { tileKey } from "@/lib/stackacres-td/movement";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { expect, type APIRequestContext, type BrowserContext, type Page } from "./fixtures";

type Point = { x: number; y: number };

interface AreaProp { tag?: string; x: number; y: number; w: number; h: number; sway?: unknown; blocks?: [number, number][] }
interface AreaExit { to: string; x: number; y: number; w: number; h: number; spawn: Point }
interface AreaFile { props: AreaProp[]; exits: AreaExit[]; blocked: [number, number][] }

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

export const ADMIN_SECRET = "playwright-admin-secret";

export async function unlockAdmin(admin: APIRequestContext) {
  expect((await admin.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
}

export async function grantAccess(admin: APIRequestContext, profileId: string) {
  expect((await admin.post("/api/admin/stackacres-access", { data: { profileId, allowed: true } })).ok()).toBe(true);
}

export async function setGold(admin: APIRequestContext, profile: { id: string; goldBalance: number }, gold: number) {
  const delta = gold - profile.goldBalance;
  if (delta !== 0) expect((await admin.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta } })).ok()).toBe(true);
}

export async function admitGuest(context: BrowserContext): Promise<string> {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  return profile.id;
}

export async function pickSaveOne(page: Page) {
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).click({ timeout: 30_000 });
}

export async function enterFarm(page: Page, query = "") {
  await page.goto(`/games/stackacres${query}`);
  await pickSaveOne(page);
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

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

export async function tapSettledWorld(page: Page, at: Point) {
  const point = await worldPoint(page, at);
  await page.mouse.click(point.x, point.y);
}

export async function tapShopkeeper(page: Page, name: "marlowe" | "nell") {
  const point = () => page.evaluate((who) => {
    const scene = (window as unknown as Handle).__stackacres.scene;
    const sprite = scene.npcSprites.get(who)?.sprite;
    return !scene.travelling && sprite?.visible ? { x: sprite.x, y: sprite.y - 16 } : null;
  }, name);
  await expect.poll(point).not.toBeNull();
  await tapSettledWorld(page, (await point())!);
}

export async function takeKitchenJob(page: Page) {
  await tapShopkeeper(page, "marlowe");
  const manager = page.getByRole("dialog", { name: "Restaurant manager" });
  await expect(manager).toContainText("Marlowe, manager");
  await manager.getByRole("button", { name: "Are you hiring?" }).click();
  await manager.getByRole("button", { name: "Accept the job" }).click();
  await expect(manager).toHaveCount(0);
  await expect(page.getByText("Paid shift", { exact: true })).toBeVisible();
}

function areaFile(area: string): AreaFile {
  const file = path.join(process.cwd(), "public/stackacres-td/areas", area, "area.json");
  return JSON.parse(readFileSync(file, "utf8")) as AreaFile;
}

export function exitOf(area: string, to: string): AreaExit {
  const exit = areaFile(area).exits.find((e) => e.to === to);
  if (!exit) throw new Error(`${area} has no way to ${to}`);
  return exit;
}

export function doorOf(area: string, to: string): Point {
  const exit = exitOf(area, to);
  return { x: exit.x + exit.w / 2, y: exit.y - 24 };
}

/** Which Homestead squares are walked on, from the map itself, so moving a building does not leave a test behind. */
function homesteadSquares() {
  const { props, blocked } = areaFile("homestead");
  const solid = new Set([...blocked, ...props.flatMap((prop) => prop.blocks ?? [])].map(([tx, ty]) => `${tx},${ty}`));
  return { props, open: (tx: number, ty: number) => !solid.has(`${tx},${ty}`) };
}

/** A walkable square of road or path on the Homestead, where nothing may be built, as far as can be from anything to use. */
export function roadSquare(): { tx: number; ty: number } {
  const { props, open } = homesteadSquares();
  const usable = props.filter((prop) => prop.tag || prop.sway);
  let best = { tx: 0, ty: 0, room: -1 };
  for (let ty = 1; ty < HOMESTEAD_MAP_HEIGHT - 1; ty++) {
    for (let tx = 1; tx < HOMESTEAD_MAP_WIDTH - 1; tx++) {
      const around = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [tx + dx, ty + dy] as const));
      if (!around.every(([x, y]) => open(x, y) && !isHomesteadHoeableMapTile(x, y) && !isWildMapTile(x, y))) continue;
      const room = Math.min(...usable.map((prop) => Math.hypot(prop.x - tx * 16, prop.y - ty * 16)));
      if (room > best.room) best = { tx, ty, room };
    }
  }
  if (best.room < 0) throw new Error("no open road on the Homestead");
  return { tx: best.tx, ty: best.ty };
}

/** An ordinary yard tree with open ground in front of it to swing from. */
export function yardTree(): Point & { id: string } {
  const { props, open } = homesteadSquares();
  const tree = props.find((prop) => {
    const [tx, ty] = [Math.floor(prop.x / 16), Math.floor(prop.y / 16)];
    return prop.sway !== undefined && prop.h >= 30 && !prop.tag && ty > 4 &&
      [1, 2].every((dy) => [-1, 0, 1].every((dx) => open(tx + dx, ty + dy)));
  });
  if (!tree) throw new Error("no yard tree with room in front of it on the Homestead");
  return { x: tree.x, y: tree.y, id: `homestead-tree-${tree.x}-${tree.y}` };
}

export function propCentre(area: string, tag: string): Point {
  const file = areaFile(area);
  const { props } = area === "farmhouse" ? composeHouse(file as unknown as Parameters<typeof composeHouse>[0], STARTING_HOUSE_LAYOUT) as unknown as typeof file : file;
  const prop = props.find((p) => p.tag === tag);
  if (!prop) throw new Error(`${area} has no ${tag}`);
  return { x: prop.x, y: Math.round(prop.y - prop.h / 2) };
}

export async function tapCounter(page: Page, area: string, tag: string) {
  const at = propCentre(area, tag);
  await standAt(page, area, { x: at.x, y: at.y + 40 });
  await tapWorld(page, at);
}

export async function tapSeedStall(page: Page) {
  await standAt(page, "city", { x: 884, y: 732 });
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

/** Squares in a row a new farm can hoe at once: nothing lying on them, and no tree close enough to take the tap. */
export function grassRun(length: number, near = { tx: 29, ty: 25 }): { tx: number; ty: number }[] {
  const littered = cropFieldObstacleKeys(new Set());
  const trees = yardObstaclePlacements.filter((placement) => placement.kind === "tree");
  const { open } = homesteadSquares();
  const bare = (tx: number, ty: number) =>
    isHomesteadHoeableMapTile(tx, ty) && !isWildMapTile(tx, ty) && open(tx, ty) && !littered.has(tileKey(tx, ty)) &&
    !trees.some((tree) => Math.abs(tree.tx - tx) <= 1 && ty <= tree.ty && ty >= tree.ty - 3);
  let best: { tx: number; ty: number } | null = null;
  const off = (at: { tx: number; ty: number }) => Math.hypot(at.tx - near.tx, at.ty - near.ty);
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
    for (let tx = 0; tx + length <= HOMESTEAD_MAP_WIDTH; tx++) {
      const clear = Array.from({ length }, (_, dx) => bare(tx + dx, ty));
      if (clear.every(Boolean) && (!best || off({ tx, ty }) < off(best))) best = { tx, ty };
    }
  }
  if (!best) throw new Error(`no ${length} bare yard squares in a row on the Homestead`);
  const start = best;
  return Array.from({ length }, (_, dx) => ({ tx: start.tx + dx, ty: start.ty }));
}

export async function admitWithGold(context: BrowserContext, admin: APIRequestContext, gold: number): Promise<string> {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };
  await grantAccess(admin, profile.id);
  await setGold(admin, profile, gold);
  return profile.id;
}

export async function dismissRay(page: Page) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const welcome = page.locator(".profile-overlay .sa-cta");
    if ((await welcome.count()) === 0) return;
    await welcome.first().click();
    await page.waitForTimeout(300);
  }
}

export async function farmFixture(context: BrowserContext, fixture: "flour-contract" | "chop-board" | "beta-account") {
  const adminCookies = (await context.cookies()).filter((cookie) => cookie.path === "/api/admin");
  await context.addCookies(adminCookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
  const response = await context.request.post("/api/dev/stackacres-fixture", { data: { fixture } });
  expect(response.ok(), `fixture ${fixture}: ${response.status()} ${await response.text()}`).toBe(true);
}

/** Turns the farmer without walking him. A timed stick nudge carries him a different distance on every machine. */
export async function faceDown(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __stackacres: { scene: { facing: string } } }).__stackacres.scene.facing = "down";
  });
  await page.waitForTimeout(200);
}
