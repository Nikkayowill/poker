// Leaving for the home screen must let go of the map: the Phaser game, its scene and its WebGL context. Once, a
// removed "walk to" pointer whose arrow was still animating kept all of it alive, and every return to the farm left
// another whole game behind. Counts live objects through the browser's own debugger, after a forced clean-up.
import type { CDPSession } from "@playwright/test";
import { expect, test } from "./fixtures";
import { admitGuest, enterFarm, pickSaveOne } from "./farm";

test.use({ viewport: { width: 932, height: 430 } });

async function alive(cdp: CDPSession, prototype: string): Promise<number> {
  await cdp.send("HeapProfiler.collectGarbage");
  const { result } = await cdp.send("Runtime.evaluate", { expression: prototype });
  const { objects } = await cdp.send("Runtime.queryObjects", { prototypeObjectId: result.objectId! });
  const { result: length } = await cdp.send("Runtime.callFunctionOn", {
    objectId: objects.objectId!, functionDeclaration: "function () { return this.length; }", returnByValue: true,
  });
  // The list itself holds what it found; let it go or the next count finds the same objects again.
  await cdp.send("Runtime.releaseObject", { objectId: objects.objectId! });
  await cdp.send("Runtime.releaseObject", { objectId: result.objectId! });
  return length.value as number;
}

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
