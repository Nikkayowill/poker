// Leaving for the home screen must let go of the map: the Phaser game, its scene and its WebGL context. Once, a
// removed "walk to" pointer whose arrow was still animating kept all of it alive, and every return to the farm left
// another whole game behind. Counts live objects through the browser's own debugger, after a forced clean-up.
import { expect, test } from "./fixtures";
import { admitGuest, enterFarm, pickSaveOne } from "./farm";
import { aliveCount as alive, goTo } from "./perf";

test.use({ viewport: { width: 932, height: 430 } });

test("leaving for the home screen and coming back leaves no old map behind", async ({ context, page }) => {
  test.setTimeout(240_000);
  await admitGuest(context);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await enterFarm(page);
  const cdp = await context.newCDPSession(page);
  for (let round = 0; round < 3; round++) {
    // Long enough for the pointers to the ways out to be on screen, which is what used to hold the map.
    await page.waitForTimeout(1500);
    const leave = page.getByRole("button", { name: "Return to home screen" });
    if (!(await leave.isVisible())) await page.getByRole("button", { name: "More" }).click();
    await leave.click();
    await page.getByRole("button", { name: "Go to the home screen" }).click();
    await page.waitForFunction(() => !("__stackacres" in window), null, { timeout: 60_000 });
    await pickSaveOne(page);
    await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  }
  await page.waitForTimeout(1000);
  expect(await alive(cdp, "window.__stackacres.game.constructor.prototype"), "Phaser games alive").toBe(1);
  expect(await alive(cdp, "window.__stackacres.scene.constructor.prototype"), "map scenes alive").toBe(1);
  expect(await alive(cdp, "WebGLRenderingContext.prototype"), "WebGL contexts alive").toBe(1);
});

test("a trip to town and back leaves no compiled shader behind", async ({ context, page }) => {
  test.setTimeout(240_000);
  await admitGuest(context);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await enterFarm(page);
  const cdp = await context.newCDPSession(page);
  // Town's river compiles a shader of its own. Phaser 3.90 destroys it with the town but leaves its uniform handles
  // with the renderer, and each handle keeps the program; water-film.ts lets them go by hand.
  const round = async () => {
    await goTo(page, "city");
    await goTo(page, "homestead");
  };
  await round();
  const settled = await alive(cdp, "WebGLProgram.prototype");
  for (let trip = 0; trip < 3; trip++) await round();
  expect(await alive(cdp, "WebGLProgram.prototype"), "compiled shader programs alive").toBe(settled);
});

test("going back into a place sends none of its pictures to the graphics card again", async ({ context, page }) => {
  test.setTimeout(240_000);
  await admitGuest(context);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
    const w = window as unknown as { __sent: string[] };
    w.__sent = [];
    const send = WebGLRenderingContext.prototype.texImage2D as (...args: unknown[]) => void;
    WebGLRenderingContext.prototype.texImage2D = function (this: WebGLRenderingContext, ...args: unknown[]) {
      const source = args[args.length - 1];
      if (source instanceof HTMLImageElement || source instanceof HTMLCanvasElement) w.__sent.push(`${source.width}x${source.height}`);
      send.apply(this, args);
    } as typeof WebGLRenderingContext.prototype.texImage2D;
  });
  await enterFarm(page);
  for (const place of ["city", "grocery"]) await goTo(page, place);
  await page.evaluate(() => { (window as unknown as { __sent: string[] }).__sent = []; });
  // Its water's shader reads the ground, the mask and the film. Handing Phaser sampling options for them, or leaving
  // its own defaults in place, uploads each again in full: 14 MB of ground, and a visible stop at the door.
  await goTo(page, "city");
  const sent = await page.evaluate(() => (window as unknown as { __sent: string[] }).__sent);
  // The forest past the map's edge is a new canvas of 100,000 pixels for each map, so the line is drawn above that.
  const large = sent.filter((size) => { const [w, h] = size.split("x").map(Number); return w * h > 500_000; });
  expect(large, "large pictures uploaded again").toEqual([]);
});
