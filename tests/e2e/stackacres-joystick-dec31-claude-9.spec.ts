// The thumb stick being let go, or interrupted, on small phones, with its centre fixed and following the thumb.
// stackacres-mobile.spec.ts covers one overlay and one rotation; this covers both stick styles at both sizes.
// Chromium only: it drives touch over CDP. Window blur and a hidden tab are sent as their events.
//
//   STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-joystick-dec31-claude-9 --trace off
import { expect, test, type Browser, type Page } from "./fixtures";
import { admitGuest, standAt } from "./farm";

type Point = { x: number; y: number };
type Finger = Point & { id: number };
type Farm = { __stackacres: { scene: { pos: Point; stick: Point | null } } };

const SIZES = [{ width: 844, height: 390 }, { width: 568, height: 320 }];
const STYLES = ["fixed", "floating"] as const;

test.describe.configure({ mode: "serial" });

async function openFarm(browser: Browser, size: (typeof SIZES)[number], style: (typeof STYLES)[number]) {
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  await admitGuest(context);
  const page = await context.newPage();
  await page.addInitScript((centre) => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
    window.localStorage.setItem("stackacres.stick-style.v1", centre);
  }, style);
  await page.goto("/games/stackacres");
  await page.locator(".sa-play-go").tap({ timeout: 60_000 });
  await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap({ timeout: 30_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await expect(page.locator(".sa-loading")).toBeHidden();
  await expect(page.locator("html")).toHaveJSProperty("dataset.saStickStyle", style === "floating" ? style : undefined);
  await standAt(page, "homestead", { x: 496, y: 344 });
  return { context, page };
}

const push = (page: Page) => page.evaluate(() => (window as unknown as Farm).__stackacres.scene.stick);
const farmer = (page: Page) => page.evaluate(() => ({ ...(window as unknown as Farm).__stackacres.scene.pos }));

async function middleOf(page: Page, selector: string): Promise<Point> {
  const box = (await page.locator(selector).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The stick as drawn: not held, its knob in the middle and its base back where it rests. */
async function expectLetGo(page: Page, rest: Point, message: string) {
  await expect.poll(() => push(page), { message: `${message}: still pushing` }).toBeNull();
  await expect(page.locator(".sa-joystick"), message).not.toHaveClass(/is-held/);
  await expect.poll(() => page.locator(".sa-joystick").evaluate((stick) =>
    ["--kx", "--ky", "--bx", "--by"].map((name) => Number.parseFloat((stick as HTMLElement).style.getPropertyValue(name) || "0"))),
  { message: `${message}: knob or base left off centre` }).toEqual([0, 0, 0, 0]);
  await expect.poll(async () => {
    const at = await middleOf(page, ".sa-joystick");
    return Math.hypot(at.x - rest.x, at.y - rest.y);
  }, { message: `${message}: stick did not come home` }).toBeLessThan(1);
}

async function expectStandingStill(page: Page, message: string) {
  await page.waitForTimeout(150);
  const before = await farmer(page);
  await page.waitForTimeout(400);
  expect(await farmer(page), message).toEqual(before);
}

for (const size of SIZES) {
  for (const style of STYLES) {
    test(`the ${style} stick lets go cleanly at ${size.width}x${size.height}`, async ({ browser }) => {
      const { context, page } = await openFarm(browser, size, style);
      const cdp = await context.newCDPSession(page);
      const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", touchPoints: Finger[] = []) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
      const rest = await middleOf(page, ".sa-joystick");

      /** A thumb down a little off the middle, then pushed left from where it landed. */
      const grab = async () => {
        const down = { id: 1, x: rest.x + (style === "floating" ? 14 : 0), y: rest.y };
        await send("touchStart", [down]);
        const thumb = { ...down, x: down.x - 30 };
        await send("touchMove", [thumb]);
        await expect.poll(() => push(page)).toEqual({ x: -1, y: 0 });
        return { down, thumb };
      };

      // Analog heading and the deliberate turn: left, then up, then an angle between, without lifting.
      let { down, thumb } = await grab();
      await send("touchMove", [{ ...down, y: down.y - 30 }]);
      await expect.poll(() => push(page)).toEqual({ x: 0, y: -1 });
      await send("touchMove", [{ ...down, x: down.x + 26, y: down.y - 15 }]);
      await expect.poll(async () => {
        const now = await push(page);
        return !!now && now.x > 0.7 && now.y < -0.2 && now.y > -0.7;
      }, { message: "an angled push was snapped or lost" }).toBe(true);

      // Lifted far outside the stick and its catch area.
      const far = { id: 1, x: size.width / 2, y: size.height / 3 };
      await send("touchMove", [far]);
      await expect.poll(async () => (await push(page))?.x ?? 0).toBeGreaterThan(0);
      await send("touchEnd");
      await expectLetGo(page, rest, "lifted outside the stick");
      await expectStandingStill(page, "he walked on after a lift outside the stick");

      // A second thumb on the stick neither steers nor releases it.
      ({ thumb } = await grab());
      const other = { id: 2, x: rest.x + 24, y: rest.y };
      await send("touchStart", [thumb, other]);
      await send("touchMove", [thumb, { ...other, y: other.y - 20 }]);
      await page.waitForTimeout(100);
      expect(await push(page), "a second thumb steered").toEqual({ x: -1, y: 0 });
      await send("touchEnd", [{ ...other, y: other.y - 20 }]);
      await page.waitForTimeout(100);
      expect(await push(page), "lifting the second thumb let the first go").toEqual({ x: -1, y: 0 });
      await send("touchEnd");
      await expectLetGo(page, rest, "first thumb lifted after the second");

      // The system takes the touch away, the window loses focus, or the tab is hidden.
      for (const [what, interrupt] of [
        ["touch cancelled", () => send("touchCancel")],
        ["window blurred", () => page.evaluate(() => void window.dispatchEvent(new Event("blur")))],
        ["tab hidden", () => page.evaluate(() => {
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
          document.dispatchEvent(new Event("visibilitychange"));
          delete (document as unknown as { visibilityState?: string }).visibilityState;
        })],
      ] as const) {
        ({ thumb } = await grab());
        await interrupt();
        await expectLetGo(page, rest, what);
        if (what !== "touch cancelled") {
          await send("touchMove", [{ ...thumb, y: thumb.y - 20 }]);
          await page.waitForTimeout(100);
          expect(await push(page), `${what}: the old thumb took hold again`).toBeNull();
          await send("touchEnd");
        }
        await expectStandingStill(page, `he walked on after ${what}`);
      }

      // The map opens over a drag, then closes while that thumb is still down.
      ({ thumb } = await grab());
      const map = { id: 2, ...(await middleOf(page, ".htp-trigger")) };
      await send("touchStart", [thumb, map]);
      await send("touchEnd", [map]);
      const close = page.getByRole("button", { name: "Close the map" });
      await expect(close).toBeVisible();
      await expectLetGo(page, rest, "map opened mid-drag");
      await close.dispatchEvent("click");
      await expect(close).toHaveCount(0);
      await send("touchMove", [{ ...thumb, y: thumb.y - 20 }]);
      await expectStandingStill(page, "the old thumb walked him once the map closed");
      await send("touchEnd");

      // Turned upright mid-drag, and back.
      ({ thumb } = await grab());
      await page.setViewportSize({ width: size.height, height: size.width });
      await expect(page.locator(".sa-rotate")).toBeVisible();
      await expect.poll(() => push(page)).toBeNull();
      await send("touchCancel");
      await page.setViewportSize(size);
      await expect(page.locator(".sa-rotate")).toHaveCount(0);
      await expectLetGo(page, rest, "turned and turned back");
      await expectStandingStill(page, "he walked on after turning the phone");

      // And a fresh thumb steers the way it is pushed, from a centre that has not shifted.
      ({ down } = await grab());
      await send("touchMove", [{ ...down, y: down.y + 30 }]);
      await expect.poll(() => push(page)).toEqual({ x: 0, y: 1 });
      await send("touchEnd");
      await expectLetGo(page, rest, "after every interruption");
      await context.close();
    });
  }
}
