import { expect, test } from "./fixtures";
import { contentLength, sampleFrames, summarizeLoad } from "./stackacres-perf-sampling";

test("each phase owns one frame loop and releases it and the stick even when blocked", async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  const fixture = await page.evaluateHandle(() => {
    const state = { reads: 0, direction: 0, x: 0, blocked: false };
    const scene = {
      areaName: "homestead",
      isRaining: false,
      farmerPoint() {
        state.reads++;
        if (!state.blocked) state.x += state.direction * 36;
        return { x: state.x, y: 0 };
      },
      setStick(push: { x: number } | null) {
        state.direction = push?.x ?? 0;
      },
    };
    Object.assign(window, { __stackacres: { scene } });
    return state;
  });
  const read = () => fixture.jsonValue();
  const advance = async (reads: number) => {
    await expect.poll(async () => (await read()).reads).toBeGreaterThan(reads);
    await page.clock.runFor(64);
    // Deliver the timeout late. The denominator must include the delay.
    await page.clock.fastForward(64);
  };
  const run = async (walking: boolean) => {
    const { reads } = await read();
    const [result] = await Promise.all([
      page.evaluate(sampleFrames, { area: "homestead", walking, ms: 72 }),
      advance(reads),
    ]);
    return result;
  };

  for (const walking of [false, true, false]) {
    const before = await read();
    const sample = await run(walking);
    expect(sample.seconds).toBeCloseTo(0.128, 4);
    expect(sample.raining).toBe(false);
    expect(sample.frames).toBeGreaterThan(0);
    expect(sample.movingFrames).toBe(walking ? sample.frames : 0);
    expect(sample.distancePx).toBe(36 * sample.movingFrames);
    await page.clock.runFor(64);
    expect(await read()).toMatchObject({ reads: before.reads + 1 + sample.frames, direction: 0 });
  }

  await fixture.evaluate((state) => { state.blocked = true; });
  await expect(run(true)).rejects.toThrow(/walking: farmer moved on 0\//);
  const stopped = await read();
  expect(stopped.direction).toBe(0);
  await page.clock.runFor(64);
  expect(await read()).toEqual(stopped);
});

test("weather selection rejects the wrong farm and rain starting mid-sample", async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  const scene = await page.evaluateHandle(() => {
    const scene = {
      areaName: "city",
      isRaining: true,
      reads: 0,
      farmerPoint() {
        this.reads++;
        return { x: 0, y: 0 };
      },
    };
    Object.assign(window, { __stackacres: { scene } });
    return scene;
  });
  const dry = () => page.evaluate(sampleFrames, { area: "city", walking: false, ms: 100, expectedRain: false });
  await expect(dry()).rejects.toThrow("expected dry weather");
  await scene.evaluate((s) => { s.isRaining = false; });
  const result = expect(dry()).rejects.toThrow("weather changed during sampling");
  await expect.poll(() => scene.evaluate((s) => s.reads)).toBe(1);
  await page.clock.runFor(32);
  await scene.evaluate((s) => { s.isRaining = true; });
  await page.clock.runFor(32);
  await scene.evaluate((s) => { s.isRaining = false; });
  await page.clock.runFor(64);
  await result;
});

test("incomplete download totals stay unknown and only known lengths enter the ranking", () => {
  const summary = summarizeLoad([
    { url: "/api/one", type: "fetch", bytes: contentLength("1024") },
    { url: "/api/two", type: "fetch", bytes: contentLength(undefined) },
    { url: "/empty", type: "image", bytes: contentLength("0") },
    { url: "/_next/dev", type: "script", bytes: contentLength("invalid") },
  ]);
  expect(summary.load.api).toEqual({ count: 2, bytes: null, knownBytes: 1024, unknownCount: 1 });
  expect(summary.load.image).toEqual({ count: 1, bytes: 0, knownBytes: 0, unknownCount: 0 });
  expect(summary.load["js-css(dev)"].bytes).toBeNull();
  expect(summary.apiCalls).toEqual(["/api/one", "/api/two"]);
  expect(summary.biggestAssets).toEqual(["1KB /api/one", "0KB /empty"]);
});
