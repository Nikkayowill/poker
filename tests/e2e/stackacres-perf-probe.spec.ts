// A measurement probe, not a test: it only runs when PERF_OUT names a file to write.
//   STACKACRES_BROWSER=1 PERF_OUT=/tmp/perf.json pnpm exec playwright test stackacres-perf-probe --trace off
// It writes what the farm downloads, a CPU profile standing still and walking (busiest functions, and who causes
// texture uploads and pixel reads), and how often each farm function and component runs a second. Run it before and
// after a change meant to make the farm faster, and compare. Numbers come from the dev build, so compare, don't quote.
import { writeFileSync } from "node:fs";
import { admitWithWeather, test, type Response } from "./fixtures";
import { contentLength, sampleFrames, summarizeLoad } from "./stackacres-perf-sampling";
import { enterFarm, grantAccess, unlockAdmin } from "./farm";

test.use({ viewport: { width: 932, height: 430 } });

test("measure the farm", async ({ context, page, request }) => {
  test.skip(!process.env.PERF_OUT, "Set PERF_OUT to run the probe.");
  test.setTimeout(300_000);
  const weather = process.env.PERF_WEATHER;
  if (weather !== undefined && weather !== "dry" && weather !== "rain") throw new Error("PERF_WEATHER must be dry or rain");
  const expectedRain = weather === undefined ? undefined : weather === "rain";
  if (expectedRain === undefined) {
    const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
    await unlockAdmin(context.request);
    await grantAccess(context.request, profile.id);
  } else {
    // Selecting a guest clears the browser cookies. Keep the admin session separate.
    await unlockAdmin(request);
    await admitWithWeather(context, request, ({ today }) => today === expectedRain);
  }
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });

  const requests: { url: string; bytes: number | null; type: string }[] = [];
  const record = (response: Response) => {
    const bytes = contentLength(response.headers()["content-length"]);
    requests.push({ url: new URL(response.url()).pathname, bytes, type: response.request().resourceType() });
  };
  const out: Record<string, unknown> = {};
  const cdp = await context.newCDPSession(page);
  const profileFor = async (area: string, walking: boolean, ms: number) => {
    const label = `${walking ? "walking" : "idle"}-${area}`;
    await cdp.send("Profiler.start");
    let sample, cpu, apiCallsDuring;
    try {
      const before = requests.length;
      sample = await page.evaluate(sampleFrames, { area, walking, ms, expectedRain });
      apiCallsDuring = requests.slice(before).filter((r) => r.url.startsWith("/api/")).map((r) => r.url);
    } finally {
      cpu = (await cdp.send("Profiler.stop")).profile;
    }
    const profileSeconds = (cpu.endTime - cpu.startTime) / 1e6;
    const { samples, timeDeltas } = cpu;
    if (!samples || !timeDeltas || !(profileSeconds > 0)) throw new Error(`Missing CPU timing for ${label}`);
    const self = new Map<number, number>();
    samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (timeDeltas[i] ?? 0)));
    const byFn = new Map<string, number>();
    const byFile = new Map<string, number>();
    let busy = 0;
    for (const node of cpu.nodes) {
      const us = self.get(node.id) ?? 0;
      const name = node.callFrame.functionName || "(anonymous)";
      if (name === "(idle)" || name === "(program)") continue;
      busy += us;
      const file = node.callFrame.url.replace(/^.*\/_next\/static\/chunks\//, "").replace(/\?.*$/, "").slice(-70);
      byFn.set(`${name} @ ${file}:${node.callFrame.lineNumber}`, (byFn.get(`${name} @ ${file}:${node.callFrame.lineNumber}`) ?? 0) + us);
      byFile.set(file, (byFile.get(file) ?? 0) + us);
    }
    const top = (m: Map<string, number>, n: number) =>
      [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / 1000).toFixed(1)}ms ${k}`);
    const parent = new Map<number, (typeof cpu.nodes)[number]>();
    for (const node of cpu.nodes) for (const child of node.children ?? []) parent.set(child, node);
    const callers = new Map<string, number>();
    for (const node of cpu.nodes) {
      if (!["texImage2D", "getImageData", "bufferSubData"].includes(node.callFrame.functionName)) continue;
      const us = self.get(node.id) ?? 0;
      const chain: string[] = [];
      for (let up = parent.get(node.id); up && chain.length < 40; up = parent.get(up.id)) {
        if (!/phaser/.test(up.callFrame.url) && up.callFrame.functionName) chain.push(`${up.callFrame.functionName}:${up.callFrame.lineNumber}`);
      }
      const key = `${node.callFrame.functionName} <- ${chain.slice(0, 4).join(" <- ")}`;
      callers.set(key, (callers.get(key) ?? 0) + us);
    }
    out[`${label}-native-callers`] = top(callers, 12);
    out[label] = {
      ...sample,
      profileSeconds,
      busyMsPerSecond: Math.round(busy / 1000 / profileSeconds),
      apiCallsDuring,
      topFiles: top(byFile, 12),
      topFunctions: top(byFn, 40),
    };
  };

  const countCalls = async (area: string, walking: boolean, ms: number) => {
    const label = `calls-${walking ? "walking" : "idle"}-${area}`;
    await cdp.send("Profiler.startPreciseCoverage", { callCount: true, detailed: false });
    let coverage, seconds;
    try {
      const start = await cdp.send("Profiler.takePreciseCoverage");
      const sample = await page.evaluate(sampleFrames, { area, walking, ms, expectedRain });
      coverage = await cdp.send("Profiler.takePreciseCoverage");
      seconds = coverage.timestamp - start.timestamp;
      if (!(seconds > 0)) throw new Error(`Missing coverage timing for ${label}`);
      out[`${label}-sample`] = { ...sample, coverageSeconds: seconds };
    } finally {
      await cdp.send("Profiler.stopPreciseCoverage");
    }
    const rows: [number, string][] = [];
    for (const script of coverage.result) {
      if (!/stackacres|lib_/.test(script.url)) continue;
      const file = script.url.replace(/^.*\/chunks\//, "").slice(0, 44);
      for (const fn of script.functions) {
        const count = fn.ranges[0]?.count ?? 0;
        if (count > 0 && fn.functionName) rows.push([count, `${fn.functionName} @ ${file}`]);
      }
    }
    out[label] = rows.sort((a, b) => b[0] - a[0]).slice(0, 60).map(([c, n]) => `${Math.round(c / seconds)}/s ${n}`);
    out[`${label}-components`] = rows.filter(([, n]) => /^[A-Z][A-Za-z]+ @/.test(n)).sort((a, b) => b[0] - a[0]).slice(0, 40).map(([c, n]) => `${(c / seconds).toFixed(1)}/s ${n}`);
  };

  const measureArea = async (area: string, first: boolean) => {
    if (!first || area !== "homestead") {
      await page.evaluate(async (name) => {
        const scene = (window as unknown as { __stackacres: { scene: {
          placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
        } } }).__stackacres.scene;
        const file = (await (await fetch(`/stackacres-td/areas/${name}/area.json`)).json()) as {
          width: number; height: number; tile: number; spawn?: { x: number; y: number };
        };
        const spot = file.spawn ?? { x: (file.width * file.tile) / 2, y: (file.height * file.tile) / 2 };
        await scene.placeFarmer(name, spot);
      }, area);
      await page.waitForTimeout(6000);
    }
    await profileFor(area, false, 12_000);
    await countCalls(area, false, 5_000);
    await profileFor(area, true, 6_000);
    await countCalls(area, true, 4_000);
    // Who asks the engine to re-sort everything by depth, and how often the sort really runs.
    out[`depth-sorts-${area}`] = await page.evaluate(async (expectedRain) => {
      const scene = (window as unknown as { __stackacres: { scene: {
        isRaining: boolean;
        children: { queueDepthSort: () => void; depthSort: () => void; sortChildrenFlag: boolean };
      } } }).__stackacres.scene;
      const raining = scene.isRaining;
      if (expectedRain !== undefined && raining !== expectedRain) throw new Error("Unexpected weather before depth sorts");
      const list = scene.children;
      const askers = new Map<string, number>();
      let sorts = 0;
      const queue = list.queueDepthSort;
      const sort = list.depthSort;
      list.queueDepthSort = function patched(this: unknown) {
        const stack = (new Error().stack ?? "").split("\n").slice(2);
        const own = stack.find((line) => !/phaser|sortAt/.test(line)) ?? stack[0] ?? "?";
        const key = own.trim().replace(/\(?https?:\/\/[^)]*\/chunks\//, "(").slice(0, 90);
        askers.set(key, (askers.get(key) ?? 0) + 1);
        return queue.call(this);
      };
      list.depthSort = function patched(this: { sortChildrenFlag: boolean }) {
        if (this.sortChildrenFlag) sorts += 1;
        return sort.call(this);
      };
      const start = performance.now();
      try {
        await new Promise((done) => setTimeout(done, 4000));
        const seconds = (performance.now() - start) / 1000;
        if (scene.isRaining !== raining) throw new Error("Weather changed during depth sorts");
        return {
          raining,
          seconds,
          sortsPerSecond: sorts / seconds,
          askers: [...askers].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => `${(n / seconds).toFixed(0)}/s ${k}`),
        };
      } finally {
        list.queueDepthSort = queue;
        list.depthSort = sort;
      }
    }, expectedRain);
    // Anything skipped as off screen whose real outline (origin and rotation counted) is on screen. Should be none.
    out[`wrongly-skipped-${area}`] = await page.evaluate(() => {
      const scene = (window as unknown as { __stackacres: { scene: {
        children: { list: { visible: boolean; alpha: number; willRender?: (camera: unknown) => boolean; getBounds?: () => { x: number; y: number; right: number; bottom: number }; frame?: { name: string } }[] };
        cameras: { main: { worldView: { x: number; y: number; right: number; bottom: number } } };
      } } }).__stackacres.scene;
      const camera = scene.cameras.main;
      const view = camera.worldView;
      let skipped = 0;
      const wrong: string[] = [];
      for (const o of scene.children.list) {
        if (!o.visible || o.alpha === 0 || !o.willRender || !o.getBounds) continue;
        if (o.willRender(camera)) continue;
        const b = o.getBounds();
        const onScreen = b.x < view.right && b.right > view.x && b.y < view.bottom && b.bottom > view.y;
        if (!onScreen) skipped += 1;
        else {
          const deep = Math.min(b.right - view.x, view.right - b.x, b.bottom - view.y, view.bottom - b.y);
          const extra = o as unknown as { rotation?: number; originX?: number; originY?: number; x?: number; y?: number; displayWidth?: number };
          wrong.push(`${o.frame?.name ?? "?"} overlaps ${deep.toFixed(1)}px rot ${(extra.rotation ?? 0).toFixed(3)} origin ${extra.originX},${extra.originY} x ${Math.round(extra.x ?? 0)} w ${Math.round(extra.displayWidth ?? 0)} view ${Math.round(view.x)}..${Math.round(view.right)}`);
        }
      }
      return { skippedOffScreen: skipped, wronglySkipped: wrong.slice(0, 10), wrongCount: wrong.length };
    });
    out[`objects-${area}`] = await page.evaluate(() => {
      const scene = (window as unknown as { __stackacres: { scene: {
        children: { list: { visible: boolean; type: string; x: number; y: number }[] };
        cameras: { main: { worldView: { x: number; y: number; right: number; bottom: number } } };
      } } }).__stackacres.scene;
      const view = scene.cameras.main.worldView;
      const list = scene.children.list;
      const shown = list.filter((o) => o.visible);
      const inView = shown.filter((o) => o.x >= view.x - 64 && o.x <= view.right + 64 && o.y >= view.y - 64 && o.y <= view.bottom + 64);
      const kinds: Record<string, number> = {};
      for (const o of shown) kinds[o.type] = (kinds[o.type] ?? 0) + 1;
      return { all: list.length, visible: shown.length, nearView: inView.length, kinds };
    });
  };

  try {
    page.on("response", record);
    await enterFarm(page);
    await page.waitForTimeout(4000);
    Object.assign(out, summarizeLoad(requests));
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
    const areas = (process.env.PERF_AREAS ?? "homestead").split(",");
    for (const [index, area] of areas.entries()) await measureArea(area, index === 0);
  } finally {
    page.off("response", record);
    await cdp.detach();
  }
  writeFileSync(process.env.PERF_OUT ?? "perf.json", JSON.stringify(out, null, 1));
});
