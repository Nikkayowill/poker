// The farm by controller and by keyboard alone: walking, the keys round the map, menus, and the faults a held
// button or an unplugged controller used to cause. No controller is plugged into a test machine, so the page is
// handed a pretend one in the browser's standard layout. Chromium only.
//
//   STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-controller --trace off
import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { admitGuest, pickSaveOne, standAt } from "./farm";

interface PretendPad {
  connected: boolean;
  mapping: string;
  id: string;
  index: number;
  axes: number[];
  buttons: { pressed: boolean; value: number }[];
}
type PadWindow = Window & {
  __pad: PretendPad;
  __pads: PretendPad[];
  __stackacres: { scene: { pos: { x: number; y: number }; zoom: number; following: boolean; soil: unknown[] } };
};

/** The standard layout's numbers. */
const A = 0;
const B = 1;
const X = 2;
const Y = 3;
const RIGHT_BUMPER = 5;
const RIGHT_TRIGGER = 7;
const START = 9;
const PAD_DOWN = 13;
const PAD_RIGHT = 15;

async function openFarmWithPad(context: BrowserContext, id = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)"): Promise<Page> {
  await admitGuest(context);
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript((name) => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
    const pad = { connected: true, mapping: "standard", id: name, index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    const page = window as unknown as PadWindow;
    page.__pad = pad;
    page.__pads = [pad];
    navigator.getGamepads = () => page.__pads as unknown as Gamepad[];
  }, id);
  await page.goto("/games/stackacres");
  await pickSaveOne(page);
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await standAt(page, "homestead", { x: 496, y: 344 });
  // A browser shows a controller only once one of its buttons has been pressed.
  await page.evaluate(() => window.dispatchEvent(new Event("gamepadconnected")));
  return page;
}

const hold = (page: Page, button: number) => page.evaluate((index) => { (window as unknown as PadWindow).__pad.buttons[index]!.pressed = true; }, button);
const lift = (page: Page, button: number) => page.evaluate((index) => { (window as unknown as PadWindow).__pad.buttons[index]!.pressed = false; }, button);
const push = (page: Page, axes: number[]) => page.evaluate((to) => { (window as unknown as PadWindow).__pad.axes = to; }, axes);
/** Down for a few frames, then up, and a moment for the farm to answer. */
async function press(page: Page, button: number) {
  await hold(page, button);
  await page.waitForTimeout(90);
  await lift(page, button);
  await page.waitForTimeout(160);
}
const farmer = (page: Page) => page.evaluate(() => ({ ...(window as unknown as PadWindow).__stackacres.scene.pos }));
const zoomOf = (page: Page) => page.evaluate(() => (window as unknown as PadWindow).__stackacres.scene.zoom);
const following = (page: Page) => page.evaluate(() => (window as unknown as PadWindow).__stackacres.scene.following);
const bedsDug = (page: Page) => page.evaluate(() => (window as unknown as PadWindow).__stackacres.scene.soil.length);
const lit = (page: Page) => page.evaluate(() => {
  const at = document.activeElement;
  return at && at !== document.body ? (at.getAttribute("aria-label") ?? at.textContent ?? "").trim() : "";
});
const dialogs = (page: Page) => page.locator('[aria-modal="true"]').count();

test("the stick walks dead straight, the buttons work the keys round the map, and hints show while it is in the hand", async ({ context }) => {
  const page = await openFarmWithPad(context);
  const start = await farmer(page);
  // A little off straight, as a thumb is.
  await push(page, [0.95, 0.09, 0, 0]);
  await expect.poll(async () => (await farmer(page)).x).toBeGreaterThan(start.x + 12);
  await push(page, [0, 0, 0, 0]);
  const stopped = await farmer(page);
  expect(stopped.y, "a nearly straight push drifted off the row").toBe(start.y);
  await page.waitForTimeout(250);
  expect(await farmer(page)).toEqual(stopped);

  // The action key comes back in the desktop layout, and the keys carry their button.
  await expect(page.locator("html")).toHaveAttribute("data-sa-pad", "xbox");
  await expect(page.locator(".sa-use-key")).toBeVisible();
  expect(await page.locator(".sa-kit-key").evaluate((key) => getComputedStyle(key, "::before").content)).toBe('"X"');

  const zoom = await zoomOf(page);
  await press(page, RIGHT_TRIGGER);
  // The view opens between two whole zooms, so the first step lands on the nearer one.
  await expect.poll(() => zoomOf(page)).toBe(Math.floor(zoom) + 1);

  await press(page, X);
  await expect(page.locator(".sa-kit-key")).toHaveAttribute("aria-expanded", "true");
  // The direction pad chooses from the drawer and does not walk him.
  const before = await farmer(page);
  await press(page, PAD_RIGHT);
  await press(page, PAD_RIGHT);
  expect(await lit(page)).toMatch(/hoe/i);
  expect(await farmer(page)).toEqual(before);
  await press(page, A);
  await expect(page.locator(".sa-kit-key")).toHaveAttribute("aria-expanded", "false");

  await press(page, Y);
  await expect(page.getByRole("button", { name: "Close the map" })).toBeVisible();
  await press(page, B);
  await expect(page.getByRole("button", { name: "Close the map" })).toHaveCount(0);

  // The right stick looks round, and walking brings the view home.
  await push(page, [0, 0, 1, 0]);
  await expect.poll(() => following(page)).toBe(false);
  await push(page, [0, 1, 0, 0]);
  await page.waitForTimeout(200);
  await push(page, [0, 0, 0, 0]);
  await expect.poll(() => following(page), { timeout: 10_000 }).toBe(true);

  // A mouse takes the screen back.
  await page.mouse.click(640, 360);
  await expect(page.locator("html")).not.toHaveAttribute("data-sa-pad");
  await expect(page.locator(".sa-use-key")).toBeHidden();
});

test("in a menu the stick moves to the nearest button, and the press that shuts it is not also a swing of the tool", async ({ context }) => {
  const page = await openFarmWithPad(context);
  await press(page, RIGHT_BUMPER);
  const beds = await bedsDug(page);

  await press(page, START);
  expect(await dialogs(page)).toBe(1);
  expect(await lit(page)).toBe("Close");
  // The stick steers the menu and he stays where he is behind it.
  const stood = await farmer(page);
  await press(page, PAD_DOWN);
  expect(await lit(page)).not.toBe("Close");
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle), "the cursor is not drawn").not.toBe("none");
  await push(page, [0, 1, 0, 0]);
  await page.waitForTimeout(250);
  await push(page, [0, 0, 0, 0]);
  expect(await farmer(page)).toEqual(stood);

  // Back up to the cross. A is Space to a button: nothing while it is down, the press when it comes up.
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).focus();
  await hold(page, A);
  await page.waitForTimeout(300);
  expect(await dialogs(page), "the button was pressed before A came up").toBe(1);
  await lift(page, A);
  await expect.poll(() => dialogs(page)).toBe(0);
  await page.waitForTimeout(700);
  expect(await bedsDug(page), "the press that shut the menu also swung the hoe").toBe(beds);
});

test("unplugging mid-walk stops him, and a wheel or a flight stick is left alone", async ({ context }) => {
  const page = await openFarmWithPad(context);
  const start = await farmer(page);
  await push(page, [1, 0, 0, 0]);
  await expect.poll(async () => (await farmer(page)).x).toBeGreaterThan(start.x + 8);
  await page.evaluate(() => { (window as unknown as PadWindow).__pads = []; });
  await page.waitForTimeout(200);
  const stopped = await farmer(page);
  await page.waitForTimeout(400);
  expect(await farmer(page)).toEqual(stopped);
  await expect(page.locator("html")).not.toHaveAttribute("data-sa-pad");

  // Plugged back in with no layout the browser knows, and resting hard over.
  await page.evaluate(() => {
    const page = window as unknown as PadWindow;
    page.__pad.mapping = "";
    page.__pads = [page.__pad];
    window.dispatchEvent(new Event("gamepadconnected"));
  });
  await page.waitForTimeout(500);
  expect(await farmer(page)).toEqual(stopped);
});

test("a PlayStation controller is named by its own shapes", async ({ context }) => {
  const page = await openFarmWithPad(context, "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)");
  await press(page, RIGHT_TRIGGER);
  await expect(page.locator("html")).toHaveAttribute("data-sa-pad", "playstation");
  expect(await page.locator(".sa-use-key").evaluate((key) => getComputedStyle(key, "::before").content)).toBe('"✕"');
  await press(page, START);
  await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page.locator(".sa-pad-help")).toContainText("Options");

  // Pressing a key's row with the controller asks for a key. Pressing it again is not an answer: the Space sent
  // for the controller must never be taken as the player's choice.
  await page.mouse.move(5, 5);
  const row = page.getByRole("button", { name: /^Move up: / });
  await row.focus();
  await press(page, RIGHT_TRIGGER);
  await press(page, A);
  await expect(row).toContainText("Press a key");
  await press(page, A);
  await press(page, A);
  await expect(page.getByRole("button", { name: "Move up: Space" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Confirm on the right-hand button, as Nintendo has it: the two buttons change places, and so do their names.
  await page.getByRole("button", { name: "Confirm button: ✕" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-sa-pad-confirm", "right");
  await expect(page.locator(".sa-pad-help")).toContainText("○Use");
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).focus();
  // The lower button now cancels: it shuts the menu as B did.
  await press(page, RIGHT_TRIGGER);
  await press(page, A);
  await expect.poll(() => dialogs(page)).toBe(0);
  expect(await page.locator(".sa-use-key").evaluate((key) => getComputedStyle(key, "::before").content)).toBe('"○"');
});

test("the keyboard alone: keys for the kit, map and menu, arrows in a menu, and the focus kept and handed back", async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await admitGuest(context);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await pickSaveOne(page);
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await standAt(page, "homestead", { x: 496, y: 344 });

  await page.keyboard.press("m");
  await expect(page.getByRole("button", { name: "Close the map" })).toBeVisible();
  await page.keyboard.press("m");
  await expect(page.getByRole("button", { name: "Close the map" })).toHaveCount(0);
  await page.keyboard.press("q");
  await expect(page.locator(".sa-kit-key")).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("q");
  await expect(page.locator(".sa-kit-key")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".sa-music-toggle")).toHaveAttribute("title", "Farm menu (J)");

  // Zoom from the keys, and 0 puts the view back as the place opened.
  const opened = await zoomOf(page);
  await page.keyboard.press("Equal");
  await expect.poll(() => zoomOf(page)).toBe(Math.floor(opened) + 1);
  await page.keyboard.press("0");
  await expect.poll(() => zoomOf(page)).toBe(opened);

  // Opened from the keyboard, so the keyboard gets its place back afterwards.
  await page.locator(".sa-music-toggle").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".sa-music-toggle")).toHaveAttribute("aria-expanded", "true");
  // A stray M in here is not the map's.
  await page.keyboard.press("m");
  await expect(page.locator(".sa-music-toggle")).toHaveAttribute("aria-expanded", "true");
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[aria-modal="true"]'));
  for (let stop = 0; stop < 30; stop += 1) {
    await page.keyboard.press("Tab");
    expect(await inside(), "Tab walked out of the open menu").toBe(true);
  }
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).focus();
  await page.keyboard.press("ArrowDown");
  expect(await lit(page)).not.toBe("Close");
  expect(await inside()).toBe(true);
  // He does not walk behind it on those arrows.
  const stood = await farmer(page);
  await page.keyboard.press("ArrowDown");
  expect(await farmer(page)).toEqual(stood);
  await page.keyboard.press("Escape");
  await expect(page.locator(".sa-music-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".sa-music-toggle")).toBeFocused();

  // With no menu the arrows walk him again.
  await page.locator(".sa-music-toggle").blur();
  await page.keyboard.down("ArrowDown");
  await expect.poll(async () => (await farmer(page)).y).toBeGreaterThan(stood.y + 6);
  await page.keyboard.up("ArrowDown");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true });

  test("mobile title settings show gestures and hide desktop and controller controls", async ({ context, page }) => {
    await admitGuest(context);
    await page.goto("/games/stackacres");
    await page.getByRole("button", { name: "Settings", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog.getByText("Pinch", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Keyboard controls", { exact: true })).toBeHidden();
    await expect(dialog.getByText("Controller", { exact: true })).toBeHidden();
  });

  test("the thumb stick moves to the other side and the keys cross over, and the choice is kept", async ({ context, page }) => {
    await admitGuest(context);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.localStorage.setItem("sa-ray-welcomed", "1");
    });
    const enter = async () => {
      await page.goto("/games/stackacres");
      await page.locator(".sa-play-go").tap({ timeout: 60_000 });
      await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap({ timeout: 30_000 });
      await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
      await expect(page.locator(".sa-joystick")).toBeVisible();
    };
    const middle = async (selector: string) => {
      const box = (await page.locator(selector).boundingBox())!;
      return box.x + box.width / 2;
    };
    await enter();
    expect(await middle(".sa-joystick")).toBeLessThan(284);
    await page.locator(".sa-music-toggle").tap();
    await page.getByRole("tab", { name: "Settings" }).tap();
    await expect(page.getByRole("navigation", { name: "Settings shortcuts" }).getByRole("button")).toHaveText(["Touch"]);
    await expect(page.getByRole("dialog").getByText("Pinch", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog").getByText("Bumpers")).toBeHidden();
    await expect(page.getByRole("dialog").getByText("Move up")).toBeHidden();
    await page.getByRole("button", { name: "Thumb stick: left side" }).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).tap();

    expect(await middle(".sa-joystick")).toBeGreaterThan(284);
    expect(await middle(".sa-use-key")).toBeLessThan(284);
    expect(await middle(".sa-kit-key")).toBeLessThan(284);
    // It still walks him from over there.
    const start = await farmer(page);
    const box = (await page.locator(".sa-joystick").boundingBox())!;
    const hand = await page.context().newCDPSession(page);
    await hand.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x: box.x + box.width / 2 - 30, y: box.y + box.height / 2 }] });
    await expect.poll(async () => (await farmer(page)).x).toBeLessThan(start.x - 6);
    await hand.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    await enter();
    expect(await middle(".sa-joystick"), "the side was forgotten").toBeGreaterThan(284);
  });

  test("a stick that follows the thumb reads no push until the thumb moves, and vibration can be switched off", async ({ context, page }) => {
    await admitGuest(context);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.localStorage.setItem("sa-ray-welcomed", "1");
      (window as unknown as { __buzzes: number }).__buzzes = 0;
      navigator.vibrate = () => {
        (window as unknown as { __buzzes: number }).__buzzes += 1;
        return true;
      };
    });
    await page.goto("/games/stackacres");
    await page.locator(".sa-play-go").tap({ timeout: 60_000 });
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap({ timeout: 30_000 });
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
    await expect(page.locator(".sa-joystick")).toBeVisible();
    const walking = () => page.evaluate(() => (window as unknown as { __stackacres: { scene: { stick: unknown } } }).__stackacres.scene.stick !== null);
    const rest = (await page.locator(".sa-joystick").boundingBox())!;
    const middle = { x: rest.x + rest.width / 2, y: rest.y + rest.height / 2 };
    const hand = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
      hand.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ id: 1, x, y: y! }] });

    // As it comes: a thumb down off the middle is a push at once.
    await touch("touchStart", middle.x + 28, middle.y);
    await expect.poll(walking).toBe(true);
    await touch("touchEnd");
    await expect.poll(walking).toBe(false);

    await page.locator(".sa-music-toggle").tap();
    await page.getByRole("tab", { name: "Settings" }).tap();
    await page.getByRole("button", { name: "Stick centre: stays put" }).tap();
    await page.getByRole("button", { name: "Vibration" }).tap();
    await expect(page.locator("html")).toHaveAttribute("data-sa-buzz", "off");
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).tap();

    // Following the thumb: the same touch moves the stick under it and walks him nowhere, until the thumb moves.
    await touch("touchStart", middle.x + 28, middle.y - 20);
    await page.waitForTimeout(250);
    expect(await walking(), "a thumb that only landed walked him").toBe(false);
    const moved = (await page.locator(".sa-joystick").boundingBox())!;
    expect(Math.round(moved.x + moved.width / 2)).toBe(Math.round(middle.x + 28));
    await touch("touchMove", middle.x + 28 + 30, middle.y - 20);
    await expect.poll(walking).toBe(true);
    await touch("touchEnd");
    await expect.poll(walking).toBe(false);
    // And it glides home.
    await expect.poll(async () => Math.round((await page.locator(".sa-joystick").boundingBox())!.x)).toBe(Math.round(rest.x));
    expect(await page.evaluate(() => (window as unknown as { __buzzes: number }).__buzzes), "it buzzed with vibration off").toBe(0);
  });

  test("after a drag takes the view off him, a key offers the way back", async ({ context, page }) => {
    await admitGuest(context);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.localStorage.setItem("sa-ray-welcomed", "1");
    });
    await page.goto("/games/stackacres");
    await page.locator(".sa-play-go").tap({ timeout: 60_000 });
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap({ timeout: 30_000 });
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
    const back = page.getByRole("button", { name: "Back to the farmer" });
    await expect(back).toHaveCount(0);
    // The loading picture stays up a moment over the map, and takes any touch meant for it.
    await expect(page.locator(".sa-loading")).toBeHidden();

    const hand = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
      hand.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ id: 1, x, y: 150 }] });
    await touch("touchStart", 380);
    for (const x of [350, 320, 290, 260]) await touch("touchMove", x);
    await touch("touchEnd");
    await expect(back).toBeVisible();
    // Clear of the thumb controls on either side of it.
    const key = (await back.boundingBox())!;
    const stick = (await page.locator(".sa-joystick").boundingBox())!;
    expect(key.x).toBeGreaterThan(stick.x + stick.width);
    expect(key.y + key.height).toBeLessThanOrEqual(320);

    await page.waitForTimeout(700); // Chrome swallows a tap that follows a swipe at once
    await back.tap();
    await expect(back).toHaveCount(0);
    await expect.poll(() => following(page), { timeout: 10_000 }).toBe(true);
  });

  test("large buttons are larger, and still whole and apart on the smallest phone", async ({ context, page }) => {
    await admitGuest(context);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.localStorage.setItem("sa-ray-welcomed", "1");
    });
    await page.goto("/games/stackacres");
    await page.locator(".sa-play-go").tap({ timeout: 60_000 });
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap({ timeout: 30_000 });
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
    const keys = () => page.evaluate(() => {
      const drawn = Array.from(document.querySelectorAll<HTMLElement>(".sa-kit-key, .sa-music-toggle, .htp-trigger, .sa-clock, .sa-joystick, .sa-energy"))
        .map((key) => ({ name: key.className.split(" ")[0]!, box: key.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 0);
      const off = drawn.filter(({ box }) => box.left < 0 || box.top < 0 || box.right > window.innerWidth || box.bottom > window.innerHeight).map(({ name }) => name);
      const over: string[] = [];
      drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => {
        if (a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1) over.push(`${a.name}/${b.name}`);
      }));
      const height = (name: string) => drawn.find((key) => key.name === name)?.box.height ?? 0;
      return { off, over, menu: height("sa-music-toggle"), stick: height("sa-joystick") };
    });
    const normal = await keys();
    await page.locator(".sa-music-toggle").tap();
    await page.getByRole("tab", { name: "Settings" }).tap();
    await page.getByRole("button", { name: "Button size: normal" }).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).tap();
    const large = await keys();
    expect(large.menu).toBeGreaterThan(normal.menu);
    expect(large.stick).toBeGreaterThan(normal.stick);
    expect(large.off).toEqual([]);
    expect(large.over).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("a sheet rises clear of the keyboard for the name being typed, and goes back", async ({ context, page }) => {
    await admitGuest(context);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      // No test browser has a keyboard to bring up. This stands in for the part of the screen one leaves.
      const view = Object.assign(new EventTarget(), { height: window.innerHeight, width: window.innerWidth, scale: 1, offsetTop: 0, offsetLeft: 0 });
      Object.defineProperty(window, "visualViewport", { get: () => view });
      (window as unknown as { __keyboard: (visible: number) => void }).__keyboard = (visible) => {
        view.height = visible;
        view.dispatchEvent(new Event("resize"));
      };
    });
    // A first farm starts unnamed. The name is asked for from the second one on.
    await page.goto("/games/stackacres");
    await page.locator(".sa-play-go").tap({ timeout: 60_000 });
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap({ timeout: 30_000 });
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
    await page.goto("/games/stackacres");
    await page.locator(".sa-play-go").tap({ timeout: 60_000 });
    await page.getByRole("button", { name: "Start a new farm in save slot 2" }).tap({ timeout: 30_000 });
    const name = page.locator("#sa-farm-name");
    await expect(name).toBeFocused();
    const rests = (await name.boundingBox())!;
    expect(rests.y + rests.height, "the field no longer sits where a keyboard covers it; this test wants another").toBeGreaterThan(160);

    await page.evaluate(() => (window as unknown as { __keyboard: (visible: number) => void }).__keyboard(150));
    await expect.poll(async () => { const box = (await name.boundingBox())!; return box.y + box.height; }).toBeLessThanOrEqual(150);
    expect((await name.boundingBox())!.y).toBeGreaterThanOrEqual(0);

    await page.evaluate(() => (window as unknown as { __keyboard: (visible: number) => void }).__keyboard(window.innerHeight));
    await expect.poll(async () => (await name.boundingBox())!.y).toBe(rests.y);
  });
});
