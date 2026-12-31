// A measurement probe, not a test: it only runs when PERF_OUT names a file to write.
//   STACKACRES_BROWSER=1 PERF_OUT=/tmp/perf.json pnpm exec playwright test stackacres-perf-probe --trace off
// For each area it writes two kinds of number, taken apart so one does not disturb the other:
//   frames-*   nothing attached: frame times, Phaser's own update and render time, long tasks, how far he walked.
//   idle-*, walking-*, calls-*, depth-sorts-*   with the profiler on: where the time goes, and who asks for what.
// Options: PERF_AREAS=homestead,city,empire  PERF_HOUR=22 (night)  PERF_RAIN=1  PERF_LIGHT=1 (frames only, quick)
//   PERF_DPR=3 (a phone's pixel density).
// Compare two runs with `pnpm perf:acres:compare before.json after.json`. See docs/stackacres-performance-benchmarks.md.
// Numbers come from the dev build, so compare, don't quote.
import { writeFileSync } from "node:fs";
import { test } from "./fixtures";
import { enterFarm, grantAccess, unlockAdmin } from "./farm";
import { environment, goTo, patrol, sceneCounts, startFrames, stopFrames } from "./perf";

// PERF_DPR=3 draws at a phone's pixel density: the canvas is then three times as wide and as tall.
test.use({ viewport: { width: 932, height: 430 }, deviceScaleFactor: Number(process.env.PERF_DPR ?? 1) });

interface ProfileNode {
  id: number;
  children?: number[];
  callFrame: { functionName: string; url: string; lineNumber: number };
  selfTime?: number;
}

test("measure the farm", async ({ context, page }) => {
  test.skip(!process.env.PERF_OUT, "Set PERF_OUT to run the probe.");
  test.setTimeout(900_000);
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });

  const requests: { url: string }[] = [];
  page.on("response", (response) => {
    requests.push({ url: new URL(response.url()).pathname });
  });
  const light = process.env.PERF_LIGHT === "1";
  const startedAt = Date.now();
  await enterFarm(page);
  const out: Record<string, unknown> = {};
  out.msToMapReady = Date.now() - startedAt;
  await page.waitForTimeout(4000);
  out.environment = await environment(page);
  out.conditions = { hour: process.env.PERF_HOUR ?? "server clock", rain: process.env.PERF_RAIN === "1", farm: "new save" };

  // What the browser itself says it fetched. `transfer` is bytes on the wire (0 when it came from the cache),
  // `encoded` the compressed body and `decoded` the body once unpacked. Phaser fetches each picture and then hands
  // the bytes to an <img> through a blob: address; those second reads are not downloads and are left out.
  const resources = await page.evaluate(() =>
    (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      .filter((entry) => !entry.name.startsWith("blob:"))
      .map((entry) => ({
        url: new URL(entry.name).pathname,
        kind: entry.initiatorType,
        transfer: entry.transferSize,
        encoded: entry.encodedBodySize,
        decoded: entry.decodedBodySize,
        ms: Math.round(entry.duration),
        endedAt: Math.round(entry.responseEnd),
      })),
  );
  const kindOf = (url: string) =>
    url.startsWith("/_next/") ? "js-css(dev)" : url.startsWith("/api/") ? "api"
      : /\.(png|webp|jpg|svg)$/.test(url) ? "image" : /\.(mp3|wav|ogg|mp4|webm)$/.test(url) ? "media" : url.endsWith(".json") ? "json" : "other";
  const byType = new Map<string, { count: number; transferKb: number; encodedKb: number; decodedKb: number; sizeUnknown: number }>();
  for (const r of resources) {
    const kind = kindOf(r.url);
    const row = byType.get(kind) ?? { count: 0, transferKb: 0, encodedKb: 0, decodedKb: 0, sizeUnknown: 0 };
    row.count += 1;
    row.transferKb += r.transfer / 1024;
    row.encodedKb += r.encoded / 1024;
    row.decodedKb += r.decoded / 1024;
    // The browser reports nothing for some responses (a media element that streams, for one). Counted, never
    // passed off as an empty file.
    if (r.encoded === 0 && r.decoded === 0) row.sizeUnknown += 1;
    byType.set(kind, row);
  }
  out.load = Object.fromEntries([...byType].map(([kind, row]) => [kind, {
    count: row.count, transferKb: Math.round(row.transferKb), encodedKb: Math.round(row.encodedKb), decodedKb: Math.round(row.decodedKb), sizeUnknown: row.sizeUnknown,
  }]));
  out.apiCalls = resources.filter((r) => r.url.startsWith("/api/")).map((r) => `${r.ms}ms ${r.url}`);
  const seen = new Map<string, number>();
  for (const r of resources) seen.set(r.url, (seen.get(r.url) ?? 0) + 1);
  out.fetchedTwice = [...seen].filter(([url, n]) => n > 1 && !url.startsWith("/_next/")).map(([url, n]) => `${n}x ${url}`);
  out.biggestAssets = resources
    .filter((r) => !r.url.startsWith("/_next/"))
    .sort((a, b) => b.encoded - a.encoded)
    .slice(0, 20)
    .map((r) => `${Math.round(r.encoded / 1024)}KB (${Math.round(r.decoded / 1024)}KB unpacked) ${r.url}`);

  const cdp = await context.newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 });

  const profileFor = async (label: string, ms: number) => {
    const before = requests.length;
    await cdp.send("Profiler.start");
    await page.waitForTimeout(ms);
    const { profile: cpu } = (await cdp.send("Profiler.stop")) as unknown as {
      profile: { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] };
    };
    const self = new Map<number, number>();
    cpu.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (cpu.timeDeltas[i] ?? 0)));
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
    const parent = new Map<number, ProfileNode>();
    const byNodeId = new Map(cpu.nodes.map((n) => [n.id, n]));
    for (const node of cpu.nodes) for (const child of node.children ?? []) parent.set(child, node);
    const callers = new Map<string, number>();
    for (const node of cpu.nodes) {
      if (!["texImage2D", "getImageData", "bufferSubData"].includes(node.callFrame.functionName)) continue;
      const us = self.get(node.id) ?? 0;
      const chain: string[] = [];
      for (let up = parent.get(node.id); up && chain.length < 40; up = parent.get(up.id)) {
        if (!/phaser/.test(up.callFrame.url) && up.callFrame.functionName) chain.push(`${up.callFrame.functionName}:${up.callFrame.lineNumber}`);
      }
      void byNodeId;
      const key = `${node.callFrame.functionName} <- ${chain.slice(0, 4).join(" <- ")}`;
      callers.set(key, (callers.get(key) ?? 0) + us);
    }
    out[`${label}-native-callers`] = top(callers, 12);
    out[label] = {
      seconds: ms / 1000,
      busyMsPerSecond: Math.round(busy / ms),
      apiCallsDuring: requests.slice(before).filter((r) => r.url.startsWith("/api/")).map((r) => r.url),
      topFiles: top(byFile, 12),
      topFunctions: top(byFn, 40),
    };
  };

  const countCalls = async (label: string, ms: number, during?: () => Promise<void>) => {
    await cdp.send("Profiler.startPreciseCoverage", { callCount: true, detailed: false });
    await cdp.send("Profiler.takePreciseCoverage");
    if (during) await during();
    await page.waitForTimeout(ms);
    const { result } = (await cdp.send("Profiler.takePreciseCoverage")) as unknown as {
      result: { url: string; functions: { functionName: string; ranges: { count: number; startOffset: number }[] }[] }[];
    };
    await cdp.send("Profiler.stopPreciseCoverage");
    const rows: [number, string][] = [];
    for (const script of result) {
      if (!/stackacres|lib_/.test(script.url)) continue;
      const file = script.url.replace(/^.*\/chunks\//, "").slice(0, 44);
      for (const fn of script.functions) {
        const count = fn.ranges[0]?.count ?? 0;
        if (count > 0 && fn.functionName) rows.push([count, `${fn.functionName} @ ${file}`]);
      }
    }
    out[label] = rows.sort((a, b) => b[0] - a[0]).slice(0, 60).map(([c, n]) => `${Math.round(c / (ms / 1000))}/s ${n}`);
    out[`${label}-components`] = rows.filter(([, n]) => /^[A-Z][A-Za-z]+ @/.test(n)).sort((a, b) => b[0] - a[0]).slice(0, 40).map(([c, n]) => `${(c / (ms / 1000)).toFixed(1)}/s ${n}`);
  };
  if (process.env.PERF_HOUR) {
    await page.evaluate((hour) => (window as unknown as { __stackacres: { scene: { setClock: (h: number) => void } } }).__stackacres.scene.setClock(hour), Number(process.env.PERF_HOUR));
  }
  // A new farm's first day is rainy or dry by chance, and rain is three hundred more things to draw. Always set it.
  const rain = process.env.PERF_RAIN === "1";
  const readWeather = () => page.evaluate(() => (window as unknown as {
    __stackacres: { scene: { isRaining: boolean } };
  }).__stackacres.scene.isRaining);
  const frames = async (label: string, ms: number, walking: boolean, area: string) => {
    await page.evaluate((on) => (window as unknown as {
      __stackacres: { scene: { setRainy: (enabled: boolean) => void } };
    }).__stackacres.scene.setRainy(on), rain);
    const raining = await readWeather();
    if (raining !== rain) throw new Error(label + ": requested weather did not take effect");
    await startFrames(page);
    if (walking) await patrol(page, ms, area);
    else await page.waitForTimeout(ms);
    const sample = await stopFrames(page);
    if ((await readWeather()) !== raining) throw new Error(label + ": weather changed during sampling");
    if (walking && sample.walked <= 0) throw new Error(label + ": the farmer did not move");
    out[label] = { ...sample, raining };
  };
  // PERF_AREAS="city,empire" measures other places too: the farmer is put at each one's arrival spot.
  for (const area of (process.env.PERF_AREAS ?? "homestead").split(",")) {
    if (area !== "homestead") {
      out[`enter-ms-${area}`] = await goTo(page, area);
      await page.waitForTimeout(6000);
    }
    await frames(`frames-idle-${area}`, 10_000, false, area);
    out[`scene-${area}`] = await sceneCounts(page);
    await frames(`frames-walking-${area}`, 10_000, true, area);
    const ended = await sceneCounts(page);
    // He must still be where he was put, or every number after this is another place's.
    out[`stayed-in-${area}`] = ended.area === (out[`scene-${area}`] as { area: string }).area;
    if (light) continue;
    await profileFor(`idle-${area}`, 12_000);
    await countCalls(`calls-idle-${area}`, 5_000);
    const walk = patrol(page, 11_500, area);
    await page.waitForTimeout(700);
    await profileFor(`walking-${area}`, 6_000);
    await countCalls(`calls-walking-${area}`, 4_000);
    await walk;
    // Who asks the engine to re-sort everything by depth, and how often the sort really runs.
    out[`depth-sorts-${area}`] = await page.evaluate(async () => {
      const scene = (window as unknown as { __stackacres: { scene: {
        children: { queueDepthSort: () => void; depthSort: () => void; sortChildrenFlag: boolean };
      } } }).__stackacres.scene;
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
      await new Promise((done) => setTimeout(done, 4000));
      list.queueDepthSort = queue;
      list.depthSort = sort;
      return { sortsPerSecond: sorts / 4, askers: [...askers].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => `${(n / 4).toFixed(0)}/s ${k}`) };
    });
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
  }

  writeFileSync(process.env.PERF_OUT ?? "perf.json", JSON.stringify(out, null, 1));
});
