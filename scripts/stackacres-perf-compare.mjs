#!/usr/bin/env node
// Compares what the StackAcres probes wrote before and after a change.
//   pnpm perf:acres:compare before.json after.json
//   pnpm perf:acres:compare before-1.json,before-2.json,before-3.json after-1.json,after-2.json,after-3.json
// Give several runs of each side, comma separated, and it compares medians and shows each side's spread. A change
// smaller than the spread is marked "noise": it is not evidence of anything. Add --all to list every number, not only
// the ones that moved; add a word to show only rows containing it (`... after.json city`).
import { readFileSync } from "node:fs";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const all = args.includes("--all");
const [beforeArg, afterArg, only] = args.filter((arg) => arg !== "--all");
if (!beforeArg || !afterArg) {
  console.error("Usage: pnpm perf:acres:compare <before.json[,more]> <after.json[,more]> [--all] [filter]");
  process.exit(1);
}

const read = (list) => list.split(",").map((file) => JSON.parse(readFileSync(file, "utf8")));

/** Every number in a result, by its path. Lists of text (the profiler's "top functions") are for reading, not comparing. */
function numbers(value, path, into) {
  if (typeof value === "number") into.set(path, value);
  else if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) numbers(child, path ? `${path}.${key}` : key, into);
  }
  return into;
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function side(runs) {
  const byPath = new Map();
  for (const run of runs) {
    for (const [path, value] of numbers(run, "", new Map())) {
      if (!byPath.has(path)) byPath.set(path, []);
      byPath.get(path).push(value);
    }
  }
  return byPath;
}

const before = read(beforeArg);
const after = read(afterArg);
const a = side(before);
const b = side(after);

const describe = (run) => {
  const env = run.environment;
  if (!env) return "no environment recorded (written by an older probe)";
  return `${env.commit}, ${env.build}, ${env.softwareRendering ? "SOFTWARE rendering" : "GPU"} (${env.renderer}), `
    + `${env.viewport.width}x${env.viewport.height} @${env.devicePixelRatio}x, canvas ${env.canvas.width}x${env.canvas.height}`;
};
console.log(`before (${before.length} run${before.length === 1 ? "" : "s"}): ${describe(before[0])}`);
console.log(`after  (${after.length} run${after.length === 1 ? "" : "s"}): ${describe(after[0])}`);
const envA = before[0].environment;
const envB = after[0].environment;
if (envA && envB && (envA.renderer !== envB.renderer || envA.devicePixelRatio !== envB.devicePixelRatio || envA.viewport.width !== envB.viewport.width)) {
  console.log("WARNING: the two sides were not measured on the same renderer, screen size or pixel density. Do not compare them.");
}
if (JSON.stringify(before[0].conditions) !== JSON.stringify(after[0].conditions)) {
  console.log("WARNING: the two sides ran under different conditions (hour, rain or farm).");
}
if (envA?.softwareRendering) {
  console.log("Note: no graphics card. Frame times are set by the software rasteriser; trust updateMs, renderMs, busyMsPerSecond and counts.");
}
console.log("");

const fmt = (n) => (Math.abs(n) >= 100 ? n.toFixed(0) : Math.abs(n) >= 10 ? n.toFixed(1) : n.toFixed(2));
const spread = (values) => (values.length > 1 ? ` (${fmt(Math.min(...values))}..${fmt(Math.max(...values))})` : "");
const rows = [];
for (const [path, valuesA] of a) {
  const valuesB = b.get(path);
  if (!valuesB) continue;
  if (only && !path.includes(only)) continue;
  if (/^environment\.|\.seconds$/.test(path)) continue;
  const mA = median(valuesA);
  const mB = median(valuesB);
  const delta = mB - mA;
  const percent = mA === 0 ? (delta === 0 ? 0 : Infinity) : (delta / Math.abs(mA)) * 100;
  // Noise: the medians differ by less than either side moved between its own runs. With one run a side has no
  // spread to judge by, so anything under 5% is treated as noise.
  const wobble = Math.max(Math.max(...valuesA) - Math.min(...valuesA), Math.max(...valuesB) - Math.min(...valuesB));
  const noise = valuesA.length > 1 || valuesB.length > 1 ? Math.abs(delta) <= wobble : Math.abs(percent) < 5;
  if (!all && (delta === 0 || noise)) continue;
  rows.push({ path, before: fmt(mA) + spread(valuesA), after: fmt(mB) + spread(valuesB), delta: (delta > 0 ? "+" : "") + fmt(delta),
    percent: Number.isFinite(percent) ? `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%` : "new", note: noise ? "noise" : "" });
}
if (rows.length === 0) {
  console.log("Nothing moved by more than the run-to-run spread.");
} else {
  const width = (key) => Math.max(key.length, ...rows.map((row) => row[key].length));
  const columns = ["path", "before", "after", "delta", "percent", "note"];
  const line = (row) => columns.map((key) => row[key].padEnd(width(key))).join("  ");
  console.log(line(Object.fromEntries(columns.map((key) => [key, key]))));
  for (const row of rows) console.log(line(row));
}
const gone = [...a.keys()].filter((path) => !b.has(path) && !/^environment\./.test(path));
const added = [...b.keys()].filter((path) => !a.has(path) && !/^environment\./.test(path));
if (gone.length) console.log(`\nOnly in before: ${gone.slice(0, 12).join(", ")}${gone.length > 12 ? ` and ${gone.length - 12} more` : ""}`);
if (added.length) console.log(`\nOnly in after: ${added.slice(0, 12).join(", ")}${added.length > 12 ? ` and ${added.length - 12} more` : ""}`);
