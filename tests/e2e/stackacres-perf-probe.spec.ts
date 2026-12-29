// A measurement probe, not a test: it only runs when PERF_OUT names a file to write.
//   STACKACRES_BROWSER=1 PERF_OUT=/tmp/perf.json pnpm exec playwright test stackacres-perf-probe --trace off
// It writes what the farm downloads, a CPU profile standing still and walking (busiest functions, and who causes
// texture uploads and pixel reads), and how often each farm function and component runs a second. Run it before and
// after a change meant to make the farm faster, and compare. Numbers come from the dev build, so compare, don't quote.
import { writeFileSync } from "node:fs";
import { test } from "./fixtures";
import { enterFarm, grantAccess, unlockAdmin } from "./farm";

test.use({ viewport: { width: 932, height: 430 } });

interface ProfileNode {
  id: number;
  children?: number[];
  callFrame: { functionName: string; url: string; lineNumber: number };
  selfTime?: number;
}

test("measure the farm", async ({ context, page }) => {
  test.skip(!process.env.PERF_OUT, "Set PERF_OUT to run the probe.");
  test.setTimeout(300_000);
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });

  const requests: { url: string; bytes: number; type: string }[] = [];
  page.on("response", async (response) => {
    const size = Number(response.headers()["content-length"] ?? 0);
    requests.push({ url: new URL(response.url()).pathname, bytes: size, type: response.request().resourceType() });
  });
  await enterFarm(page);
  await page.waitForTimeout(4000);
  const loaded = [...requests];

  const out: Record<string, unknown> = {};
  const byType = new Map<string, { count: number; bytes: number }>();
  for (const r of loaded) {
    const kind = r.url.startsWith("/_next/") ? "js-css(dev)" : r.url.startsWith("/api/") ? "api" : r.type;
    const row = byType.get(kind) ?? { count: 0, bytes: 0 };
    row.count += 1;
    row.bytes += r.bytes;
    byType.set(kind, row);
  }
  out.load = Object.fromEntries(byType);
  out.apiCalls = loaded.filter((r) => r.url.startsWith("/api/")).map((r) => r.url);
  out.biggestAssets = loaded
    .filter((r) => !r.url.startsWith("/_next/"))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 15)
    .map((r) => `${Math.round(r.bytes / 1024)}KB ${r.url}`);

  const cdp = await context.newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 });

  const profileFor = async (label: string, ms: number) => {
    const before = requests.length;
    const frames = await page.evaluate(() => {
      (window as unknown as { __f: number }).__f = 0;
      const tick = () => {
        (window as unknown as { __f: number }).__f += 1;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return 0;
    });
    void frames;
    await cdp.send("Profiler.start");
    await page.waitForTimeout(ms);
    const { profile: cpu } = (await cdp.send("Profiler.stop")) as unknown as {
      profile: { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] };
    };
    const count = await page.evaluate(() => (window as unknown as { __f: number }).__f);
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
      frames: count,
      busyMsPerSecond: Math.round(busy / ms),
      apiCallsDuring: requests.slice(before).filter((r) => r.url.startsWith("/api/")).map((r) => r.url),
      topFiles: top(byFile, 12),
      topFunctions: top(byFn, 40),
    };
  };

  await profileFor("idle-homestead", 12_000);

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
  await countCalls("calls-idle", 5_000);
  await countCalls("calls-walking", 5_000, () => page.keyboard.down("ArrowRight"));
  await page.keyboard.up("ArrowRight");

  // Walking: hold a direction key.
  await page.keyboard.down("ArrowRight");
  await profileFor("walking-homestead", 6_000);
  await page.keyboard.up("ArrowRight");

  writeFileSync(process.env.PERF_OUT ?? "perf.json", JSON.stringify(out, null, 1));
});
