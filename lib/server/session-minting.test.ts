import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const API_ROOT = join(process.cwd(), "app", "api");
const MINTING_CALL = "readOrCreateSessionToken";

function routeFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return entry.name === "route.ts" ? [path] : [];
  });
}

const routes = routeFiles(API_ROOT).map((path) => {
  const source = readFileSync(path, "utf8");
  return {
    name: relative(process.cwd(), path),
    source,
    handlers: [...source.matchAll(/export async function ([A-Z]+)/g)].map((match) => match[1]),
    mints: source.includes(MINTING_CALL),
  };
});

describe("session minting", () => {
  it("never mints a session token in a read-only route", () => {
    const offenders = routes
      .filter((route) => route.mints)
      .filter((route) => route.handlers.every((handler) => handler === "GET"))
      .map((route) => route.name);

    expect(offenders).toEqual([]);
  });

  it("keeps the previously-broken read routes free of minting", () => {
    const readRoutes = [
      "app/api/cosmetics/route.ts",
      "app/api/leaderboard/route.ts",
      "app/api/stripe/tiers/route.ts",
    ];

    for (const name of readRoutes) {
      const route = routes.find((candidate) => candidate.name === name);
      expect(route, `${name} should exist`).toBeDefined();
      expect(route?.mints, `${name} must not mint a session token`).toBe(false);
    }
  });
});
