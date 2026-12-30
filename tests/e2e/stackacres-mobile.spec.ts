// The farm under two thumbs: the keys stay on the screen and apart, the stick lets go when something comes over it,
// a second finger can press a key, and a turned phone comes back right. Chromium only: it drives touch over CDP.
//
//   STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-mobile --trace off
//   STACKACRES_BROWSER=1 MOBILE_MATRIX=1 pnpm exec playwright test stackacres-mobile --trace off   (every size)
import type { CDPSession } from "@playwright/test";
import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { admitGuest } from "./farm";

interface Handle {
  __stackacres: {
    game: { canvas: HTMLCanvasElement };
    scene: {
      pos: { x: number; y: number };
      stick: unknown;
      zoom: number;
      areaName: string;
      travelling: boolean;
      specs: Map<string, { tile: number; exits: { x: number; y: number; w: number }[] }>;
      placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    };
  };
}

type Size = { width: number; height: number };

const ROUTINE: Size[] = [{ width: 568, height: 320 }, { width: 844, height: 390 }];
const MATRIX: Size[] = [
  { width: 667, height: 375 }, { width: 852, height: 393 }, { width: 915, height: 412 }, { width: 932, height: 430 },
  { width: 1024, height: 768 }, { width: 1180, height: 820 },
];
const SIZES = process.env.MOBILE_MATRIX === "1" ? [...ROUTINE, ...MATRIX] : ROUTINE;

const PHONE: Size = { width: 844, height: 390 };

test.describe.configure({ mode: "serial" });

async function openPhoneFarm(context: BrowserContext): Promise<Page> {
  await admitGuest(context);
  const page = await context.newPage();
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await page.goto("/games/stackacres");
  // Not by its name: a small phone also has the app's own "Play" tab under the title screen.
  await page.locator(".sa-play-go").tap({ timeout: 60_000 });
  await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap({ timeout: 30_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await expect(page.locator(".sa-joystick")).toBeVisible();
  return page;
}

async function fingers(page: Page) {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", points: { id: number; x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  return { send };
}

async function middleOf(page: Page, selector: string) {
  const box = (await page.locator(selector).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const walking = (page: Page) => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.stick !== null);
const farmerX = (page: Page) => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.pos.x);

/** A thumb resting on the stick, pushed to the left. */
async function pushStick(page: Page) {
  const stick = await middleOf(page, ".sa-joystick");
  const thumb = { id: 1, x: stick.x - 30, y: stick.y };
  const hand = await fingers(page);
  await hand.send("touchStart", [thumb]);
  await expect.poll(() => walking(page)).toBe(true);
  return { hand, thumb };
}

for (const size of SIZES) {
  test(`the keys round the map are whole, apart and big enough at ${size.width}x${size.height}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: size.width < 1000 });
    const page = await openPhoneFarm(context);
    const keys = [".htp-trigger", ".sa-clock", ".sa-music-toggle", ".sa-kit-key", ".sa-joystick"];
    const boxes = [];
    for (const key of keys) {
      const box = (await page.locator(key).boundingBox())!;
      expect(box.x, `${key} off the left`).toBeGreaterThanOrEqual(0);
      expect(box.y, `${key} off the top`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${key} off the right`).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height, `${key} off the bottom`).toBeLessThanOrEqual(size.height);
      expect(Math.min(box.width, box.height), `${key} too small`).toBeGreaterThanOrEqual(40);
      boxes.push({ key, box });
    }
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = a.box.x + a.box.width <= b.box.x || b.box.x + b.box.width <= a.box.x
          || a.box.y + a.box.height <= b.box.y || b.box.y + b.box.height <= a.box.y;
        expect(apart, `${a.key} overlaps ${b.key}`).toBe(true);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);

    await page.locator(".sa-music-toggle").tap();
    await expect(page.locator(".modal-close")).toBeInViewport({ ratio: 1 });
    await page.locator(".sa-journal-tab", { hasText: "Settings" }).tap();
    await page.locator(".modal-close").tap();
    await expect(page.locator(".sa-journal-tab")).toHaveCount(0);
    await context.close();
  });
}

test("a second finger presses a key, and a screen that comes up takes the stick away", async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await openPhoneFarm(context);
  const kit = page.locator(".sa-kit-key");
  const { hand, thumb } = await pushStick(page);

  const tapSecond = async (selector: string) => {
    const other = { id: 2, ...(await middleOf(page, selector)) };
    await hand.send("touchStart", [thumb, other]);
    await hand.send("touchEnd", [other]);
  };

  await tapSecond(".sa-kit-key");
  await expect(kit).toHaveAttribute("aria-expanded", "true");
  expect(await walking(page), "opening the bag keeps him walking").toBe(true);

  await tapSecond(".htp-trigger");
  await expect(page.getByRole("button", { name: "Close the map" })).toBeVisible();
  await expect.poll(() => walking(page), { message: "he walks on behind the map" }).toBe(false);
  await hand.send("touchEnd", []);

  // One finger still presses once: a key that toggled twice would stay as it was.
  await page.getByRole("button", { name: "Close the map" }).tap();
  const before = await kit.getAttribute("aria-expanded");
  await kit.tap();
  await expect(kit).toHaveAttribute("aria-expanded", before === "true" ? "false" : "true");
  await context.close();
});

test("turning the phone under a held stick stops him, and the farm comes back the right size", async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await openPhoneFarm(context);
  const { hand } = await pushStick(page);

  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await expect(page.locator(".sa-rotate")).toBeVisible();
  await expect.poll(() => walking(page)).toBe(false);
  const stopped = await farmerX(page);
  await page.waitForTimeout(500);
  expect(await farmerX(page)).toBe(stopped);
  await hand.send("touchCancel", []);

  await page.setViewportSize(PHONE);
  await expect(page.locator(".sa-rotate")).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => {
      const canvas = (window as unknown as Handle).__stackacres.game.canvas;
      return Math.abs(canvas.width / canvas.height - canvas.clientWidth / canvas.clientHeight) < 0.01;
    }))
    .toBe(true);

  // And the stick works again.
  const again = await pushStick(page);
  await again.hand.send("touchEnd", []);
  await expect.poll(() => walking(page)).toBe(false);
  await context.close();
});

test("a big room is drawn large enough to see him on the smallest phone", async ({ browser }) => {
  const context = await browser.newContext({ viewport: ROUTINE[0]!, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await openPhoneFarm(context);
  for (const area of ["restaurant", "gym", "grocery"]) {
    await page.evaluate((name) => {
      const scene = (window as unknown as Handle).__stackacres.scene;
      const door = scene.specs.get(name)!.exits[0]!;
      return scene.placeFarmer(name, { x: door.x + door.w / 2, y: door.y - 24 });
    }, area);
    await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.areaName)).toBe(area);
    await expect
      .poll(() => page.evaluate(() => {
        const { scene, game } = (window as unknown as Handle).__stackacres;
        const perCss = game.canvas.width / game.canvas.clientWidth;
        return (scene.specs.get(scene.areaName)!.tile * scene.zoom) / perCss;
      }), { message: `${area}: CSS pixels to a tile` })
      .toBeGreaterThanOrEqual(16);
  }
  await context.close();
});
