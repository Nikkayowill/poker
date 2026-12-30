#!/usr/bin/env node
// Runs the StackAcres economy model. Reads the game's rule modules only: no database, no network, no credentials.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { dashboardHtml } from "./dashboard.mjs";
import { loadTs } from "./load.mjs";

const HELP = `Usage: pnpm run simulate:acres -- [options]

  --scenario <ids>    profile ids, comma separated. "all" (default) or "mixed" (the diversified entrepreneur)
  --days <list>       farm days to run, e.g. 100 or 7,30,100 (default 7,30,60,100,365)
  --seeds <list>      random seeds (default 1,2,3)
  --start-gold <list> Gold in the wallet on day one, comma separated (default 1000)
  --set name=value    try a hypothetical price, repeatable. Nothing in the game changes.
  --list-prices       print every price name --set accepts
  --out <dir>         where to write (default .stackacres-economy/)`;

const { values } = parseArgs({
  // pnpm passes the "--" separator through.
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    scenario: { type: "string", default: "all" },
    days: { type: "string", default: "7,30,60,100,365" },
    seeds: { type: "string", default: "1,2,3" },
    "start-gold": { type: "string", default: "1000" },
    set: { type: "string", multiple: true, default: [] },
    "list-prices": { type: "boolean", default: false },
    out: { type: "string", default: ".stackacres-economy" },
    help: { type: "boolean", default: false },
  },
});

function numbers(text, flag, min) {
  const list = text.split(",").map(Number);
  if (list.some((n) => !Number.isInteger(n) || n < min)) throw new Error(`${flag} wants whole numbers of at least ${min}.`);
  return list;
}

function csv(rows) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const cell = (v) => {
    const text = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [keys, ...rows.map((row) => keys.map((key) => row[key]))].map((line) => line.map(cell).join(",")).join("\n") + "\n";
}

function markdown(report) {
  const gold = (n) => Math.round(n).toLocaleString("en-US");
  const lines = ["# StackAcres economy run", "", "Model output, not measured play.", ""];
  if (report.overridden.length) {
    lines.push("**Hypothetical prices:** " + report.overridden.map((o) => `${o.name} ${o.listed} -> ${o.value}`).join(", "), "");
  }
  lines.push("| Scenario | Start Gold | Farm days | Real days | End Gold | Wealth | Passive share |", "|---|--:|--:|--:|--:|--:|--:|");
  for (const s of report.summary) {
    lines.push(`| ${s.profile} | ${gold(s.startGold)} | ${s.farmDays} | ${s.realDays} | ${gold(s.endGold)} | ${gold(s.wealth)} | ${Math.round(s.passiveShare * 100)}% |`);
  }
  lines.push("", "| Investment | Cost | Net per real day | Payback (real days) | Yearly return |", "|---|--:|--:|--:|--:|");
  for (const i of report.investments) {
    lines.push(`| ${i.investment} | ${gold(i.cost)} | ${gold(i.netPerDay)} | ${i.paybackDays === null ? "never" : i.paybackDays.toFixed(1)} | ${i.annualRoi === null ? "-" : `${Math.round(i.annualRoi * 100)}%`} |`);
  }
  lines.push("", "| Bought to keep | Price | Played as | Real days until it retires | Batches | Gold over its life |", "|---|--:|---|--:|--:|--:|");
  for (const l of report.lifetimes) {
    lines.push(`| ${l.label} | ${gold(l.price)} | ${l.routine} | ${Math.round(l.realDays)} | ${Math.round(l.batches)} | ${gold(l.net)} |`);
  }
  return lines.join("\n") + "\n";
}

async function main() {
  if (values.help) return console.log(HELP);
  const runner = await loadTs("/lib/stackacres-economy/run.ts");
  try {
    if (values["list-prices"]) {
      const { module: prices, close } = await loadTs("/lib/stackacres-economy/prices.ts");
      for (const [name, value] of Object.entries(prices.authoritativePrices())) console.log(`${name}=${value}`);
      return await close();
    }
    const overrides = Object.fromEntries(values.set.map((pair) => {
      const [name, value] = pair.split("=");
      if (!name || value === undefined || value === "" || !Number.isFinite(Number(value))) throw new Error(`--set wants name=number, got "${pair}".`);
      return [name, Number(value)];
    }));
    const report = runner.module.buildReport({
      days: numbers(values.days, "--days", 1),
      seeds: numbers(values.seeds, "--seeds", 0),
      profiles: values.scenario === "mixed" ? ["entrepreneur"] : values.scenario.split(","),
      startGold: numbers(values["start-gold"], "--start-gold", 0),
      overrides,
    });
    const out = resolve(values.out);
    mkdirSync(out, { recursive: true });
    const write = (name, text) => writeFileSync(join(out, name), text);
    write("report.json", JSON.stringify(report, null, 1));
    write("summary.md", markdown(report));
    write("report.html", dashboardHtml(report));
    for (const key of ["summary", "crops", "animals", "lifetimes", "investments", "professions", "recipes", "machines", "market", "kitchens", "orders", "repairs", "influence", "trucks"]) {
      write(`${key}.csv`, csv(report[key]));
    }
    write("results.csv", csv(report.results.map((run) => ({
      profile: run.profile, seed: run.seed, farmDays: run.farmDays, realDays: run.realDays, activeMinutes: run.activeMinutes,
      startGold: run.startGold, endGold: run.endGold, invested: run.invested, wealth: run.wealth,
      passiveIncome: run.passiveIncome, activeIncome: run.activeIncome, unmet: run.unmet,
      ...Object.fromEntries(Object.entries(run.income).map(([k, v]) => [`income_${k}`, v])),
      ...Object.fromEntries(Object.entries(run.sinks).map(([k, v]) => [`spent_${k}`, v])),
    }))));
    console.log(markdown(report));
    console.log(`Wrote report.html, report.json, summary.md and CSV files to ${out}`);
  } finally {
    await runner.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
