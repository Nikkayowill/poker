// A measurement probe, not a test: it only runs when PERF_OUT names a file to write.
//   STACKACRES_BROWSER=1 PERF_OUT=/tmp/life.json pnpm exec playwright test stackacres-perf-lifecycle --trace off
// It walks the same rounds over and over (in and out of the house, to town and into a shop and back, out to the Far
// Field and the woods, and right out to the home screen and in again) and after every few rounds counts what the
// page is holding: heap after a forced clean-up, DOM nodes, listeners, pictures and their memory, canvases, timers.
// A count that climbs with every round and never settles is a leak. One that steps up once and stays is a cache.
// Options: PERF_CYCLES=25 (rounds of each kind)  PERF_ROUNDS=house,town,far,title (which kinds).
import { writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { test } from "./fixtures";
import { enterFarm, grantAccess, pickSaveOne, unlockAdmin } from "./farm";
import { goTo, pageCounts, sceneCounts, startFrames, stopFrames, type PageCounts, type SceneCounts } from "./perf";

test.use({ viewport: { width: 932, height: 430 } });

const ROUNDS: Record<string, string[]> = {
  house: ["farmhouse", "homestead"],
  town: ["city", "grocery", "city", "homestead"],
  far: ["empire", "thicket", "roadside", "workshop", "homestead"],
};

interface Reading extends PageCounts {
  after: number;
  objects: number;
  textures: number;
  textureMb: number;
  canvases: number;
  tweens: number;
  timers: number;
  sceneListeners: number;
  animations: number;
  /** Middle time of one move between places in the rounds since the last reading. */
  moveMs: number;
}

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

/** Out through the farm's own "Return to home screen", and back in through the save picker. */
async function toTitleAndBack(page: Page): Promise<void> {
  const leave = page.getByRole("button", { name: "Return to home screen" });
  if (!(await leave.isVisible())) await page.getByRole("button", { name: "More" }).click();
  await leave.click();
  await page.getByRole("button", { name: "Go to the home screen" }).click();
  await page.waitForFunction(() => !("__stackacres" in window), null, { timeout: 60_000 });
  await pickSaveOne(page);
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

test("walk the same rounds and count what is left behind", async ({ context, page }) => {
  test.skip(!process.env.PERF_OUT, "Set PERF_OUT to run the probe.");
  test.setTimeout(3_600_000);
  const cycles = Number(process.env.PERF_CYCLES ?? 10);
  const kinds = (process.env.PERF_ROUNDS ?? "house,town,far,title").split(",");
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text().slice(0, 200));
  });
  await enterFarm(page);
  await page.waitForTimeout(3000);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");

  const read = async (after: number, moves: number[]): Promise<Reading> => {
    await page.waitForTimeout(500);
    const counts = await pageCounts(cdp, true);
    const scene: SceneCounts = await sceneCounts(page);
    return {
      after, ...counts, objects: scene.objects, textures: scene.textures, textureMb: scene.textureMb, canvases: scene.canvases,
      tweens: scene.tweens, timers: scene.timers, sceneListeners: scene.sceneListeners, animations: scene.animations, moveMs: middle(moves),
    };
  };

  const out: Record<string, unknown> = { cycles };
  // Frame times at the same spot before and after everything, to see whether the rounds left the game slower.
  await startFrames(page);
  await page.waitForTimeout(8000);
  out["frames-before"] = await stopFrames(page);

  for (const kind of kinds) {
    // One round first, unmeasured: the first visit loads and keeps pictures, which is a cache filling, not a leak.
    if (kind === "title") await toTitleAndBack(page);
    else for (const area of ROUNDS[kind]) await goTo(page, area);
    const readings: Reading[] = [await read(0, [])];
    const every = Math.max(1, Math.round(cycles / 5));
    let moves: number[] = [];
    for (let round = 1; round <= cycles; round++) {
      if (kind === "title") {
        const began = Date.now();
        await toTitleAndBack(page);
        moves.push(Date.now() - began);
      } else {
        for (const area of ROUNDS[kind]) moves.push(await goTo(page, area));
      }
      if (round % every === 0 || round === cycles) {
        readings.push(await read(round, moves));
        moves = [];
      }
    }
    out[`rounds-${kind}`] = readings;
    const first = readings[0];
    const last = readings[readings.length - 1];
    // What each round added, from the settled first reading to the last.
    out[`per-round-${kind}`] = {
      jsHeapKb: Math.round(((last.jsHeapMb - first.jsHeapMb) * 1024) / cycles),
      domNodes: (last.domNodes - first.domNodes) / cycles,
      listeners: (last.listeners - first.listeners) / cycles,
      textures: (last.textures - first.textures) / cycles,
      textureMb: Math.round(((last.textureMb - first.textureMb) / cycles) * 100) / 100,
      objects: (last.objects - first.objects) / cycles,
      timers: (last.timers - first.timers) / cycles,
      sceneListeners: (last.sceneListeners - first.sceneListeners) / cycles,
      canvases: (last.canvases - first.canvases) / cycles,
      moveMsFirst: readings[1]?.moveMs ?? 0,
      moveMsLast: last.moveMs,
    };
  }

  await startFrames(page);
  await page.waitForTimeout(8000);
  out["frames-after"] = await stopFrames(page);
  out.errors = [...new Set(errors)].slice(0, 20);
  writeFileSync(process.env.PERF_OUT ?? "life.json", JSON.stringify(out, null, 1));
});
