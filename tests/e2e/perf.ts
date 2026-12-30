// Shared by the opt-in measurement probes (stackacres-perf-probe, stackacres-perf-lifecycle). Nothing here asserts
// anything: it reads what the browser and the map are doing and hands back plain numbers.
import { execSync } from "node:child_process";
import type { CDPSession, Page } from "@playwright/test";

export interface FrameStats {
  seconds: number;
  /** Browser animation frames: how often the page was given a chance to draw. */
  frames: number;
  fps: number;
  frameMs: { median: number; p95: number; p99: number; max: number };
  over33: number;
  over50: number;
  /** Frames Phaser really drew. Fewer than `frames` means the engine skipped some. */
  engineFrames: number;
  /** Main-thread time inside Phaser's own step, per drawn frame: the scene's update, then handing the frame to WebGL.
   *  It does not include the GPU (or, with no graphics card, the software rasteriser) doing the drawing. */
  updateMs: { median: number; p95: number; max: number };
  renderMs: { median: number; p95: number; max: number };
  longTasks: { count: number; totalMs: number; longestMs: number };
  /** How far the farmer went, in map units, and the share of frames in which he moved at all. */
  walked: number;
  movingShare: number;
  heapMb: number | null;
}

interface Sampler {
  stop: () => FrameStats;
}

/** Starts one measurement in the page. Each call owns its own frame loop and listeners, and `stopFrames` removes
 *  them: the first version of the probe left every loop running, so later phases counted each frame several times. */
export async function startFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as {
      __perfSampler?: Sampler;
      __stackacres: { scene: { farmerPoint: () => { x: number; y: number } }; game: { events: { on: (e: string, f: () => void) => void; off: (e: string, f: () => void) => void } } };
    };
    w.__perfSampler?.stop();
    const { scene, game } = w.__stackacres;
    const stamps: number[] = [];
    const update: number[] = [];
    const render: number[] = [];
    let raf = 0;
    let stepAt = 0;
    let drawAt = 0;
    let walked = 0;
    let moving = 0;
    let last = scene.farmerPoint();
    const tick = (now: number) => {
      stamps.push(now);
      const at = scene.farmerPoint();
      const step = Math.hypot(at.x - last.x, at.y - last.y);
      // A jump is a doorway, not a walk.
      if (step > 0.01 && step < 40) {
        walked += step;
        moving += 1;
      }
      last = at;
      raf = requestAnimationFrame(tick);
    };
    const onPreStep = () => { stepAt = performance.now(); };
    const onPostStep = () => { drawAt = performance.now(); update.push(drawAt - stepAt); };
    const onPostRender = () => { render.push(performance.now() - drawAt); };
    game.events.on("prestep", onPreStep);
    game.events.on("poststep", onPostStep);
    game.events.on("postrender", onPostRender);
    const tasks: number[] = [];
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => { for (const entry of list.getEntries()) tasks.push(entry.duration); });
      observer.observe({ entryTypes: ["longtask"] });
    } catch {
      observer = null;
    }
    const began = performance.now();
    raf = requestAnimationFrame(tick);
    const pick = (sorted: number[], q: number) => (sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]);
    const round = (n: number) => Math.round(n * 100) / 100;
    w.__perfSampler = {
      stop: () => {
        cancelAnimationFrame(raf);
        game.events.off("prestep", onPreStep);
        game.events.off("poststep", onPostStep);
        game.events.off("postrender", onPostRender);
        observer?.disconnect();
        delete w.__perfSampler;
        const seconds = (performance.now() - began) / 1000;
        const gaps = stamps.slice(1).map((t, i) => t - stamps[i]).sort((a, b) => a - b);
        const ups = [...update].sort((a, b) => a - b);
        const draws = [...render].sort((a, b) => a - b);
        const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        return {
          seconds: round(seconds),
          frames: stamps.length,
          fps: round(stamps.length / seconds),
          frameMs: { median: round(pick(gaps, 0.5)), p95: round(pick(gaps, 0.95)), p99: round(pick(gaps, 0.99)), max: round(gaps[gaps.length - 1] ?? 0) },
          over33: gaps.filter((g) => g > 33.4).length,
          over50: gaps.filter((g) => g > 50).length,
          engineFrames: render.length,
          updateMs: { median: round(pick(ups, 0.5)), p95: round(pick(ups, 0.95)), max: round(ups[ups.length - 1] ?? 0) },
          renderMs: { median: round(pick(draws, 0.5)), p95: round(pick(draws, 0.95)), max: round(draws[draws.length - 1] ?? 0) },
          longTasks: { count: tasks.length, totalMs: round(tasks.reduce((a, b) => a + b, 0)), longestMs: round(Math.max(0, ...tasks)) },
          walked: round(walked),
          movingShare: stamps.length ? round(moving / stamps.length) : 0,
          heapMb: heap ? round(heap.usedJSHeapSize / 1048576) : null,
        };
      },
    };
  });
}

export async function stopFrames(page: Page): Promise<FrameStats> {
  return page.evaluate(() => (window as unknown as { __perfSampler: Sampler }).__perfSampler.stop());
}

const WALK_KEYS = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"] as const;

/** Holds a walking key for `ms`. He turns a quarter whenever he stops making ground, so the time measured is spent
 *  walking and not pushing against a fence, and turns back before a way out, so he is still in `area` at the end:
 *  the first version walked out of the city gate and measured the Homestead under the city's name. */
export async function patrol(page: Page, ms: number, area: string): Promise<void> {
  const exits = await page.evaluate(async (name) => {
    const file = (await (await fetch(`/stackacres-td/areas/${name}/area.json`)).json()) as { exits: { x: number; y: number; w: number; h: number }[] };
    return file.exits;
  }, area);
  const where = () => page.evaluate(() => (window as unknown as { __stackacres: { scene: { farmerPoint: () => { x: number; y: number } } } }).__stackacres.scene.farmerPoint());
  const reach = 56;
  const nearest = (at: { x: number; y: number }) => {
    let found: { x: number; y: number } | null = null;
    for (const exit of exits) {
      if (at.x > exit.x - reach && at.x < exit.x + exit.w + reach && at.y > exit.y - reach && at.y < exit.y + exit.h + reach) {
        found = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
      }
    }
    return found;
  };
  let key = 0;
  let from = await where();
  let since = Date.now();
  let turnedBack = 0;
  const face = async (next: number) => {
    if (next === key) return;
    await page.keyboard.up(WALK_KEYS[key]);
    key = next;
    await page.keyboard.down(WALK_KEYS[key]);
  };
  const until = Date.now() + ms;
  await page.keyboard.down(WALK_KEYS[key]);
  while (Date.now() < until) {
    await page.waitForTimeout(Math.min(120, Math.max(0, until - Date.now())));
    const at = await where();
    const exit = nearest(at);
    if (exit && Date.now() > turnedBack) {
      // Straight away from the doorway, whichever way he was heading: he may have been put down beside it.
      const dx = at.x - exit.x;
      const dy = at.y - exit.y;
      await face(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3));
      turnedBack = Date.now() + 1200;
      from = at;
      since = Date.now();
    } else if (Date.now() - since >= 450) {
      if (Math.hypot(at.x - from.x, at.y - from.y) < 6) await face((key + 1) % WALK_KEYS.length);
      from = at;
      since = Date.now();
    }
  }
  await page.keyboard.up(WALK_KEYS[key]);
}

/** How many objects of one kind are alive, counted by the browser's debugger after a forced clean-up.
 *  `prototype` is an expression for the kind's prototype, such as `WebGLProgram.prototype`. */
export async function aliveCount(cdp: CDPSession, prototype: string): Promise<number> {
  await cdp.send("HeapProfiler.collectGarbage");
  const { result } = await cdp.send("Runtime.evaluate", { expression: prototype });
  if (!result.objectId) return -1;
  const { objects } = await cdp.send("Runtime.queryObjects", { prototypeObjectId: result.objectId });
  const { result: length } = await cdp.send("Runtime.callFunctionOn", {
    objectId: objects.objectId!, functionDeclaration: "function () { return this.length; }", returnByValue: true,
  });
  // The list holds what it found; let it go or the next count finds the same objects again.
  await cdp.send("Runtime.releaseObject", { objectId: objects.objectId! });
  await cdp.send("Runtime.releaseObject", { objectId: result.objectId });
  return length.value as number;
}

export interface PageCounts {
  jsHeapMb: number;
  domNodes: number;
  /** Every listener the page holds, on any target: the number that climbs when a scene forgets to unhook. */
  listeners: number;
  documents: number;
}

export async function pageCounts(cdp: CDPSession, collect = false): Promise<PageCounts> {
  if (collect) await cdp.send("HeapProfiler.collectGarbage");
  const { metrics } = await cdp.send("Performance.getMetrics");
  const of = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
  return {
    jsHeapMb: Math.round((of("JSHeapUsedSize") / 1048576) * 100) / 100,
    domNodes: of("Nodes"),
    listeners: of("JSEventListeners"),
    documents: of("Documents"),
  };
}

export interface SceneCounts {
  area: string;
  objects: number;
  visible: number;
  /** Objects Phaser would hand to the renderer this frame, and those of them whose picture is nowhere near the
   *  screen: work spent on things nobody can see. */
  drawn: number;
  drawnOffScreen: number;
  byType: Record<string, number>;
  byTexture: Record<string, number>;
  textures: number;
  /** Decoded size of every picture the map holds, at four bytes a pixel. An estimate of what the graphics card is
   *  asked to keep; not the download size and not the JavaScript heap. */
  textureMb: number;
  biggestTextures: string[];
  canvases: number;
  tweens: number;
  timers: number;
  sceneListeners: number;
  animations: number;
}

export async function sceneCounts(page: Page): Promise<SceneCounts> {
  return page.evaluate(() => {
    interface Obj {
      visible: boolean; type: string; x: number; y: number;
      willRender?: (camera: unknown) => boolean;
      getBounds?: () => { x: number; y: number; right: number; bottom: number };
      texture?: { key: string };
    }
    const scene = (window as unknown as { __stackacres: { scene: {
      currentPlace: () => string;
      children: { list: Obj[] };
      cameras: { main: { worldView: { x: number; y: number; right: number; bottom: number } } };
      textures: { list: Record<string, { key: string; source: { width: number; height: number }[] }> };
      tweens: { getTweens: () => unknown[] };
      time: { _active: unknown[]; _pendingInsertion: unknown[] };
      events: { eventNames: () => string[]; listenerCount: (name: string) => number };
      anims: { anims: { size: number } };
    } } }).__stackacres.scene;
    const camera = scene.cameras.main;
    const view = camera.worldView;
    const list = scene.children.list;
    const byType: Record<string, number> = {};
    const byTexture: Record<string, number> = {};
    let visible = 0;
    let drawn = 0;
    let drawnOffScreen = 0;
    for (const o of list) {
      byType[o.type] = (byType[o.type] ?? 0) + 1;
      if (o.texture) {
        // Phaser names a picture it makes for itself (a tiled backdrop) with a fresh random id each time.
        const key = /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(o.texture.key) ? "(made by Phaser)" : o.texture.key;
        byTexture[key] = (byTexture[key] ?? 0) + 1;
      }
      if (o.visible) visible += 1;
      if (!o.willRender || !o.willRender(camera)) continue;
      drawn += 1;
      if (!o.getBounds) continue;
      const b = o.getBounds();
      if (!(b.x < view.right && b.right > view.x && b.y < view.bottom && b.bottom > view.y)) drawnOffScreen += 1;
    }
    const sizes = Object.values(scene.textures.list).map((t) => ({
      key: t.key,
      bytes: t.source.reduce((sum, s) => sum + s.width * s.height * 4, 0),
    }));
    sizes.sort((a, b) => b.bytes - a.bytes);
    const names = scene.events.eventNames();
    return {
      area: scene.currentPlace(),
      objects: list.length,
      visible,
      drawn,
      drawnOffScreen,
      byType,
      byTexture: Object.fromEntries(Object.entries(byTexture).sort((a, b) => b[1] - a[1]).slice(0, 12)),
      textures: sizes.length,
      textureMb: Math.round((sizes.reduce((sum, s) => sum + s.bytes, 0) / 1048576) * 10) / 10,
      biggestTextures: sizes.slice(0, 12).map((s) => `${(s.bytes / 1048576).toFixed(1)}MB ${s.key}`),
      canvases: document.querySelectorAll("canvas").length,
      tweens: scene.tweens.getTweens().length,
      timers: scene.time._active.length + scene.time._pendingInsertion.length,
      sceneListeners: names.reduce((sum, name) => sum + scene.events.listenerCount(name), 0),
      animations: scene.anims.anims.size,
    };
  });
}

export interface Environment {
  commit: string;
  build: string;
  userAgent: string;
  renderer: string;
  /** True when the graphics are drawn by the processor (SwiftShader, llvmpipe). Frame rates then say little about a
   *  real phone or laptop; main-thread times and work counts still compare. */
  softwareRendering: boolean;
  phaserRenderer: string;
  viewport: { width: number; height: number };
  devicePixelRatio: number;
  canvas: { width: number; height: number };
  cores: number;
}

export async function environment(page: Page): Promise<Environment> {
  let commit = "unknown";
  try {
    commit = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
    if (execSync("git status --porcelain -- components lib app", { encoding: "utf8" }).trim()) commit += "+changes";
  } catch {
    // Not a checkout; the commit stays unknown.
  }
  const inPage = await page.evaluate(() => {
    const game = (window as unknown as { __stackacres: { game: { renderer: { type: number }; canvas: HTMLCanvasElement } } }).__stackacres.game;
    const gl = document.createElement("canvas").getContext("webgl");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = gl ? String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "no WebGL";
    return {
      userAgent: navigator.userAgent,
      renderer,
      phaserRenderer: game.renderer.type === 2 ? "webgl" : "canvas",
      viewport: { width: window.innerWidth, height: window.innerHeight },
      devicePixelRatio: window.devicePixelRatio,
      canvas: { width: game.canvas.width, height: game.canvas.height },
      cores: navigator.hardwareConcurrency,
    };
  });
  return {
    commit,
    // The handle the probes steer by only exists outside a production build.
    build: "next dev",
    softwareRendering: /swiftshader|llvmpipe|software/i.test(inPage.renderer),
    ...inPage,
  };
}

interface SceneHandle {
  placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
  travelling: boolean;
  currentPlace: () => string;
}

/** Puts the farmer at an area's own arrival spot and waits for the map to be standing. Returns how long that took. */
export async function goTo(page: Page, area: string): Promise<number> {
  return page.evaluate(async (name) => {
    const scene = (window as unknown as { __stackacres: { scene: SceneHandle } }).__stackacres.scene;
    const file = (await (await fetch(`/stackacres-td/areas/${name}/area.json`)).json()) as {
      width: number; height: number; tile: number; spawn?: { x: number; y: number };
    };
    const spot = file.spawn ?? { x: (file.width * file.tile) / 2, y: (file.height * file.tile) / 2 };
    const began = performance.now();
    await scene.placeFarmer(name, spot);
    while (scene.travelling) await new Promise((done) => setTimeout(done, 16));
    // Two frames, so the first picture of the new place has been handed to the screen.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return Math.round(performance.now() - began);
  }, area);
}
