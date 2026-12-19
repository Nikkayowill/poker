// Paste into the attached WebView console in Town Square. Walk or pan for 10 seconds.
// Samples display intervals with WebGL draws (all rAFs for Canvas). No GPU readbacks,
// dev flags or server calls. A 60 Hz clock can round adjacent samples to 16.6/16.7 ms.
(async () => {
  const canvas = document.querySelector(".sa-world-topdown canvas");
  if (!canvas || document.hidden) throw Error("Open Town Square in the foreground first.");
  const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
  const restore = [];
  const intervals = [];
  const draws = [];
  let calls = 0;
  let previous;
  let start;
  const cleanup = () => {
    while (restore.length) restore.pop()();
  };
  document.addEventListener("visibilitychange", cleanup, { once: true });
  try {
    if (gl) {
      for (const key of ["drawArrays", "drawElements"]) {
        const original = gl[key];
        const own = Object.getOwnPropertyDescriptor(gl, key);
        Object.defineProperty(gl, key, {
          configurable: true,
          value(...args) {
            calls++;
            return original.apply(gl, args);
          },
        });
        restore.push(() => {
          if (own) Object.defineProperty(gl, key, own);
          else delete gl[key];
        });
      }
    }
    do {
      const now = await new Promise(requestAnimationFrame);
      if (!canvas.isConnected || document.hidden || (gl && !restore.length)) throw Error("Session interrupted.");
      start ??= now;
      if (!gl || calls) {
        if (previous !== undefined) {
          intervals.push(now - previous);
          if (gl) draws.push(calls);
        }
        previous = now;
      }
      calls = 0;
    } while (performance.now() - start < 10000);
  } finally {
    document.removeEventListener("visibilitychange", cleanup);
    cleanup();
  }
  if (!intervals.length) throw Error("No frames recorded.");
  const fps = 1000 * intervals.length / intervals.reduce((a, b) => a + b, 0);
  const p = (sorted, fraction) => sorted[Math.ceil(sorted.length * fraction) - 1];
  intervals.sort((a, b) => a - b);
  draws.sort((a, b) => a - b);
  const report = {
    renderer: gl ? "WebGL" : "Canvas (display cadence only)",
    canvas: canvas.width + "x" + canvas.height,
    frames: intervals.length,
    fps: +fps.toFixed(2),
    p95Ms: +p(intervals, 0.95).toFixed(2),
    maxMs: +p(intervals, 1).toFixed(2),
    over16_67ms: intervals.filter(ms => ms > 16.67).length,
    over20ms: intervals.filter(ms => ms > 20).length,
    p95Draws: p(draws, 0.95) ?? null,
    maxDraws: p(draws, 1) ?? null,
  };
  console.table(report);
  return report;
})();
