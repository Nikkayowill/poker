import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const API = path.join(process.cwd(), "app/api");
const routes = readdirSync(API, { recursive: true, encoding: "utf8" })
  .filter((file) => path.basename(file) === "route.ts")
  .map((file) => ({ file: file.split(path.sep).join("/"), source: readFileSync(path.join(API, file), "utf8") }));

/** Handlers that apply the rate limit themselves. Add one here only once it calls enforceRateLimit first. */
const LIMITED = /\bsessionRoute[<(]|\b(enforceRateLimit|farmWriteGate|checkRateLimit|adminRoute|adminPost|solo(Action|Lobby)Routes?|brainStreak(Action|Lobby)Routes?|daily\w*Routes?)\(/;

describe("every API route", () => {
  it("is found", () => {
    expect(routes.length).toBeGreaterThan(100);
  });

  it("has a rate limit, unless it only exists in development", () => {
    const open = routes.filter(({ file, source }) => !file.startsWith("dev/") && !LIMITED.test(source));
    expect(open.map(({ file }) => file)).toEqual([]);
  });

  it("under /admin checks for an admin", () => {
    const admin = routes.filter(({ file }) => file.startsWith("admin/"));
    const open = admin.filter(({ source }) => !/\b(adminRoute|adminPost|isAdminAuthorized)\(/.test(source));
    expect(admin.length).toBeGreaterThan(10);
    expect(open.map(({ file }) => file)).toEqual([]);
  });

  it("under /dev is refused outside development", () => {
    const dev = routes.filter(({ file }) => file.startsWith("dev/"));
    const open = dev.filter(({ source }) => !/NODE_ENV !== "development"|!CHRONO_DELOREAN_ENABLED|!practiceFarmAllowed\(\)/.test(source));
    expect(open.map(({ file }) => file)).toEqual([]);
  });
});
