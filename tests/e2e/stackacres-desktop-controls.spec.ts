import { expect, test, type Page } from "./fixtures";
import { admitGuest, enterFarm, grantAccess, grassRun, openSave, pickSaveOne, standAt, unlockAdmin } from "./farm";
import { BINDINGS_STORAGE_KEY, DEFAULT_BINDINGS } from "@/lib/stackacres-td/keyboard-controls";

type FarmWindow = Window & { __stackacres: { scene: {
  cameras: { main: { width: number; zoom: number; worldView: { x: number } } };
  cameraState(): { zoom: number };
  player: { x: number };
  stick: { x: number; y: number } | null;
  farmerPoint(): { x: number; y: number };
  placeFarmer(area: string, at: { x: number; y: number }): void;
  clientPointFor(x: number, y: number): { x: number; y: number };
  frontMark: { x: number; y: number; visible: boolean } | null;
  targetAt(map: { x: number; y: number }): { kind: string };
} } };
const position = (page: Page) => page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.farmerPoint());

test("legacy keyboard controls keep custom keys through conflicts, cancellation, and reload", async ({ context, page }) => {
  await admitGuest(context);
  await page.goto("/games/stackacres");
  const legacy = { up: "KeyI", left: "KeyE", down: "KeyS", right: "KeyD", use: "KeyF" };
  await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [BINDINGS_STORAGE_KEY, JSON.stringify(legacy)]);
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), BINDINGS_STORAGE_KEY);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("region", { name: "Keyboard controls" }).getByRole("status");
  await button("Settings").click();

  // F is in use and E is also taken. Keep listening and allow Escape without writing anything.
  await button("Full screen: Not set").press("Enter");
  await page.keyboard.press("f");
  await expect(status).toContainText("Use / interact");
  await expect(button("Full screen: Press a key…")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button("Full screen: Not set")).toBeFocused();
  await expect(status).toBeEmpty();
  expect(await saved()).toEqual(legacy);

  // Free E, then give F to Full screen. Capturing the key must not toggle full screen.
  await button("Move left: E").press("Space");
  await page.keyboard.press("a");
  await button("Full screen: Not set").press("Enter");
  await page.keyboard.press("f");
  await expect(status).toContainText("Use / interact is now E");
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  expect(await saved()).toEqual({ ...DEFAULT_BINDINGS, up: "KeyI" });
  await page.reload();
  await button("Settings").click();
  await expect(button("Move up: I")).toBeVisible();
  await expect(button("Use / interact: E")).toBeVisible();
  await expect(button("Full screen: F")).toBeVisible();
  await button("Reset controls").press("Enter");
  await expect(button("Move up: W")).toBeVisible();
  expect(await saved()).toEqual(DEFAULT_BINDINGS);
});

test("a rebound full screen key works after leaving the farm menu and respects buttons after reload", async ({ context, page }) => {
  await admitGuest(context);
  await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
  await enterFarm(page);
  await expect(page.locator(".sa-play-screen")).toHaveCount(0);
  const stick = () => page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.stick);
  const full = () => page.evaluate(() => !!document.fullscreenElement);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.keyboard.down("w");
  await expect.poll(stick).toEqual({ x: 0, y: -1 });
  await button("More").click();
  await expect.poll(stick).toBeNull();
  await page.keyboard.up("w");
  await page.getByRole("tab", { name: "Settings" }).click();
  await button("Move up: W").press("Enter");
  await button("Full screen: F").focus();
  await expect(button("Move up: W")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(button("Full screen: Enter")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Farm menu" })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect.poll(full).toBe(true);
  await page.keyboard.press("Enter");
  await expect.poll(full).toBe(false);

  await page.reload();
  await button("Settings").press("Enter");
  await expect(button("Full screen: Enter")).toBeVisible();
  expect(await full()).toBe(false);
});

test("desktop controls move, stop, rebind and put the corners under the mouse", async ({ context, page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { profile } = await (await context.request.post("/api/profile")).json();
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Move up: W", exact: true }).click();
  await page.keyboard.press("i");
  await expect(page.getByRole("button", { name: "Move up: I", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Move up: I", exact: true }).click();
  await page.keyboard.press("Numpad0");
  await expect(page.getByRole("button", { name: "Move up: Num 0", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Move up: Num 0", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reset controls", exact: true }).click();
  await expect(page.getByRole("button", { name: "Move up: W", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Move up: W", exact: true }).click();
  await page.keyboard.press("i");
  await page.getByRole("button", { name: "Close settings", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).click();
  await page.waitForFunction(() => !!(window as unknown as FarmWindow).__stackacres);
  await expect(page.locator(".sa-play-screen")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Controls settings", exact: true })).toHaveCount(0);
  await page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.placeFarmer("homestead", { x: 496, y: 344 }));
  const start = await position(page);
  await page.keyboard.down("ArrowDown");
  await expect.poll(async () => (await position(page)).y).toBeGreaterThan(start.y + 8);
  await page.keyboard.up("ArrowDown");
  const stopped = await position(page);
  await page.waitForTimeout(150);
  expect(await position(page)).toEqual(stopped);
  await page.keyboard.down("i");
  await expect.poll(async () => (await position(page)).y).toBeLessThan(stopped.y - 5);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  const blurred = await position(page);
  await page.waitForTimeout(150);
  expect(await position(page)).toEqual(blurred);
  await page.keyboard.up("i");

  await expect(page.getByRole("button", { name: "Move down", exact: true })).toHaveCount(0);
  await expect(page.locator(".sa-use-key")).toBeHidden();
  await expect(page.locator(".sa-joystick")).toBeHidden();
  const [grass] = grassRun(1, { tx: 29, ty: 31 });
  const centre = { x: grass!.tx * 16 + 8, y: grass!.ty * 16 + 8 };
  await standAt(page, "homestead", { x: centre.x, y: centre.y - 16 });

  const corners = () => page.evaluate(() => {
    const mark = (window as unknown as FarmWindow).__stackacres.scene.frontMark;
    return mark?.visible ? { x: Math.floor(mark.x / 16), y: Math.floor(mark.y / 16) } : null;
  });
  const hover = async (map: { x: number; y: number }) => {
    const at = await page.evaluate((p) => (window as unknown as FarmWindow).__stackacres.scene.clientPointFor(p.x, p.y), map);
    await page.mouse.move(at.x, at.y);
    return at;
  };
  const bare = await page.evaluate((from) => {
    const { scene } = (window as unknown as FarmWindow).__stackacres;
    for (let ring = 2; ring <= 6; ring += 1) {
      for (let dx = -ring; dx <= ring; dx += 1) {
        for (let dy = -ring; dy <= ring; dy += 1) {
          const at = { x: from.x + dx * 16, y: from.y + dy * 16 };
          if (scene.targetAt(at).kind === "field") return at;
        }
      }
    }
    throw new Error("No bare grass near him.");
  }, centre);
  await page.waitForTimeout(600);
  await hover(bare);
  await expect.poll(corners).toEqual({ x: Math.floor(bare.x / 16), y: Math.floor(bare.y / 16) });
  await page.screenshot({ path: testInfo.outputPath("desktop-hover.png") });

  await page.keyboard.down("ArrowLeft");
  const moved = await hover({ x: bare.x + 16, y: bare.y });
  const under = () => page.evaluate((p) => {
    const { scene } = (window as unknown as FarmWindow).__stackacres;
    const mark = scene.frontMark!;
    const on = scene.clientPointFor(mark.x, mark.y);
    return mark.visible && Math.abs(on.x - p.x) < 48 && Math.abs(on.y - p.y) < 48;
  }, moved);
  await expect.poll(under).toBe(true);
  await page.keyboard.up("ArrowLeft");

  const before = await position(page);
  const at = await hover(bare);
  await page.mouse.click(at.x, at.y, { button: "right" });
  await page.waitForTimeout(150);
  expect(await position(page)).toEqual(before);

  await expect(page.getByRole("radio", { name: "Hand", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Bag", exact: true }).click();
  const bag = page.getByRole("group", { name: "Bag" });
  await expect(bag).toBeVisible();
  const box = await bag.evaluate((el) => ({ scrolls: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1, wide: el.clientWidth > el.clientHeight * 2 }));
  expect(box).toEqual({ scrolls: false, wide: true });
  await page.screenshot({ path: testInfo.outputPath("desktop-bag.png") });
  await page.keyboard.press("Escape");
  await expect(bag).toHaveCount(0);
});

test("desktop tools stay along the bottom and work by mouse and shortcut", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const belt = page.getByRole("radiogroup", { name: "Tool belt" });
  const tool = (id: string) => belt.locator(`[data-tool="${id}"]`);
  for (const width of [1280, 900, 568]) {
    const height = width === 568 ? 320 : 720;
    await page.setViewportSize({ width, height });
    await expect(belt).toBeInViewport({ ratio: 1 });
    const box = (await belt.boundingBox())!;
    expect(height - box.y - box.height).toBeLessThan(40);
    await expect(tool("can")).toBeVisible();
    await expect(tool("sprinkler")).toBeVisible();
  }
  await tool("smart").click();
  await expect(tool("smart")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("1");
  await expect(tool("hand")).toHaveAttribute("aria-checked", "true");
  await tool("hoe").click();
  await expect(tool("hoe")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("3");
  await expect(tool("can")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("q");
  await expect(page.getByRole("group", { name: "Bag", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(belt).toBeVisible();
});

test.describe("mobile landscape controls", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test("keeps the touch joystick without the desktop pad", async ({ context, page }) => {
    const { profile } = await (await context.request.post("/api/profile")).json();
    await unlockAdmin(context.request);
    await grantAccess(context.request, profile.id);
    await page.addInitScript(({ key, bindings }) => {
      localStorage.setItem("sa-ray-welcomed", "1");
      localStorage.setItem(key, JSON.stringify(bindings));
    }, { key: BINDINGS_STORAGE_KEY, bindings: { ...DEFAULT_BINDINGS, fullscreen: "Space" } });
    await page.goto("/games/stackacres");
    await page.locator(".sa-play-go").tap();
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap();
    await page.waitForFunction(() => !!(window as unknown as FarmWindow).__stackacres);
    await expect(page.locator(".sa-play-screen")).toHaveCount(0);
    await expect(page.locator(".sa-joystick")).toBeVisible();
    // A phone gets the whole screen from its home screen icon, not from a key in the corner.
    await expect(page.locator(".sa-fullscreen-toggle")).toBeHidden();
    await expect(page.getByRole("button", { name: "Controls settings", exact: true })).toBeHidden();
    await expect(page.getByRole("button", { name: "Move up", exact: true })).toBeHidden();
    // A saved desktop shortcut should not swallow activation on a phone with a keyboard.
    const kit = page.locator(".sa-kit-key");
    await kit.press("Space");
    await expect(kit).toHaveAttribute("aria-expanded", "true");
    await kit.tap();
    await expect(kit).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".sa-joystick")).toBeVisible();
  });
});

test("full screen: the key, F and Settings turn it on, the title keeps it, leaving the farm ends it", async ({ context, page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await admitGuest(context);
  await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  const full = () => page.evaluate(() => !!document.fullscreenElement);
  await expect(page.locator(".sa-play-go")).toBeVisible();
  await page.keyboard.press("f");
  await expect.poll(full).toBe(true);
  await pickSaveOne(page);
  await page.waitForFunction(() => !!(window as unknown as FarmWindow).__stackacres);
  expect(await full()).toBe(true);

  await page.getByRole("button", { name: "Leave full screen", exact: true }).click();
  await expect.poll(full).toBe(false);
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  await expect.poll(full).toBe(true);
  // Space farms. It must not press the key the mouse was just on.
  await page.keyboard.press("Space");
  await page.waitForTimeout(400);
  expect(await full()).toBe(true);

  // Space still works the farm after a tool click, without pressing the focused tool a second time.
  await page.getByRole("radio", { name: "Hoe", exact: true }).click();
  await page.keyboard.press("Space");
  await expect(page.getByRole("radio", { name: "Hoe", exact: true })).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByRole("button", { name: /^Full screen ?On$/ }).click();
  await expect.poll(full).toBe(false);
  await page.getByRole("button", { name: /^Full screen ?Off$/ }).click();
  await expect.poll(full).toBe(true);
  await page.keyboard.press("Escape");

  // The title is still part of the game.
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("button", { name: "Return to home screen" }).click();
  await page.getByRole("button", { name: "Go to the home screen" }).click();
  await expect(page.locator(".sa-play-go")).toBeVisible();
  expect(await full()).toBe(true);
  await page.getByRole("button", { name: "Back to StackChips" }).click();
  await expect(page).not.toHaveURL(/stackacres/);
  await expect.poll(full).toBe(false);
});

test("the mouse wheel zooms the map a whole step at a time, and the page stays put", async ({ context, page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await admitGuest(context);
  await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await pickSaveOne(page);
  await page.waitForFunction(() => !!(window as unknown as FarmWindow).__stackacres);
  type Zoomed = { zoom: number; zooms: { min: number; max: number } };
  const view = () => page.evaluate(() => {
    const scene = (window as unknown as { __stackacres: { scene: Zoomed } }).__stackacres.scene;
    return { zoom: scene.zoom, min: scene.zooms.min, max: scene.zooms.max };
  });
  await standAt(page, "homestead", { x: 496, y: 344 });
  // The desktop view opens between two whole zooms, so the first click of the wheel lands on the nearer one.
  const opened = await view();
  await page.mouse.move(720, 500);
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await view()).zoom).toBe(Math.floor(opened.zoom) + 1);
  const start = await view();
  expect(start.max).toBeGreaterThan(start.zoom);
  await page.waitForTimeout(300);

  await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await view()).zoom).toBe(start.zoom + 1);
  // A trackpad pinch arrives as Ctrl and the wheel, which would zoom the whole page.
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 100);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await view()).zoom).toBe(start.zoom);
  expect(await page.evaluate(() => window.devicePixelRatio)).toBe(1);

  // A trackpad swipe is a stream of small events that coasts on. The whole of it is one step.
  await page.waitForTimeout(300);
  // Sent in one go from inside the page: this machine draws too slowly to space them a frame apart as a trackpad does.
  await page.locator(".sa-world").evaluate((host) => {
    for (let event = 0; event < 40; event += 1) host.dispatchEvent(new WheelEvent("wheel", { deltaY: -9, bubbles: true, cancelable: true }));
  });
  await expect.poll(async () => (await view()).zoom).toBe(start.zoom + 1);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 100);
  await expect.poll(async () => (await view()).zoom).toBe(start.zoom);

  // Safari on a Mac sends a trackpad pinch as its own events.
  const pinch = (type: string, scale: number) => page.locator(".sa-world").evaluate((host, sent) => {
    host.dispatchEvent(Object.assign(new Event(sent.type, { bubbles: true, cancelable: true }), { scale: sent.scale }));
  }, { type, scale });
  await pinch("gesturestart", 1);
  await pinch("gesturechange", 1.1);
  await pinch("gesturechange", 1.3);
  await expect.poll(async () => (await view()).zoom).toBe(start.zoom + 1);
  await pinch("gesturechange", 1.0);
  await expect.poll(async () => (await view()).zoom).toBe(start.zoom);
  await page.waitForTimeout(300);

  // Out as far as it goes, and no further.
  for (let turn = 0; turn < start.zoom - start.min + 2; turn += 1) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(350);
  }
  await expect.poll(async () => (await view()).zoom).toBe(start.min);
  // A wheel click in the resize frame must survive the canvas fitting itself to the new viewport.
  await page.locator(".sa-world").evaluate((host) => {
    window.addEventListener("resize", () => {
      host.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true }));
    }, { once: true });
  });
  await page.setViewportSize({ width: 1400, height: 900 });
  await expect.poll(async () => (await view()).zoom).toBe(start.min + 1);
  // He still walks, and the view still follows him.
  const before = await position(page);
  await page.keyboard.down("ArrowDown");
  await expect.poll(async () => (await position(page)).y).toBeGreaterThan(before.y + 8);
  await page.keyboard.up("ArrowDown");
});

test("the first walk holds the farmer on one pixel at odd canvas widths", async ({ page, context }) => {
  await page.setViewportSize({ width: 931, height: 431 });
  await admitGuest(context);
  await openSave(page, { hour: 12 });
  await page.locator(".sa-loading").first().waitFor({ state: "hidden" });
  await page.keyboard.down("ArrowRight");
  const walk = await page.evaluate(async () => {
    const { scene } = (window as unknown as FarmWindow).__stackacres;
    const camera = scene.cameras.main;
    const start = scene.player.x;
    const anchors = new Set<number>();
    for (let i = 0; i < 80; i++) {
      await new Promise(requestAnimationFrame);
      // He first walks away from the map edge, where the camera cannot centre him.
      if (camera.worldView.x > 0) anchors.add(Math.round((scene.player.x - camera.worldView.x) * camera.zoom));
    }
    return { width: camera.width, zoom: camera.zoom, requested: scene.cameraState().zoom,
      anchors: [...anchors], moved: scene.player.x - start };
  });
  await page.keyboard.up("ArrowRight");
  expect(walk.width % 2).toBe(1);
  expect(walk.zoom).toBe(walk.requested);
  expect(walk.moved).toBeGreaterThan(30);
  expect(walk.anchors).toEqual([Math.floor(walk.width / 2)]);
});
