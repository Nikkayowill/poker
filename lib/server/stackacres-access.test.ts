import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { tokenHasStackAcresAccess } from "./stackacres-access";
import { ensureProfile, linkProfileToUser, setStackAcresAccess } from "./profile-store";

const API_DIR = join(process.cwd(), "app/api/stackacres");
const PAGE = join(process.cwd(), "app/(lobby)/games/stackacres/page.tsx");

function routeFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) found.push(...routeFiles(path));
    else if (entry === "route.ts" || entry === "route.tsx") found.push(path);
  }
  return found;
}

const gatedRoutes = routeFiles(API_DIR);

// `farmWriteGate` (app/api/stackacres/write-gate.ts) limits, then gates, then refuses a suspended account.
const WRITE_GATE = "farmWriteGate(";
const GATE_CALLS = ["tokenHasStackAcresAccess(", "stackAcresActionGate(", WRITE_GATE];

function gateCallIndex(source: string): number {
  const found = GATE_CALLS.map((name) => source.indexOf(name)).filter((i) => i >= 0);
  return found.length > 0 ? Math.min(...found) : -1;
}

function handlerBody(path: string): string {
  // Comments are stripped and names matched as calls: the route's own comment names the functions it must not call
  // early.
  const whole = readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*\/\/.*$/gm, "");
  return whole.slice(whole.search(/^export async function/m));
}

describe("the StackAcres's access gate", () => {
  it("finds the routes it is supposed to be checking", () => {
    // An empty list would make every check below pass.
    expect(gatedRoutes.length).toBeGreaterThanOrEqual(2);
  });

  it.each(gatedRoutes.map((path) => [path.slice(process.cwd().length + 1), path]))(
    "gates %s",
    (_label, path) => {
      const source = readFileSync(path, "utf8");
      expect(gateCallIndex(source), `${path} must call the gate`).toBeGreaterThanOrEqual(0);
      // The locked answer comes from the route, or from the shared write gate when that is its only gate.
      expect(source.includes("stackacresLocked") || source.includes(WRITE_GATE), `${path} must answer locked`).toBe(true);
    },
  );

  it("keeps the title public without exposing a checkout or a guest shortcut", () => {
    const source = readFileSync(PAGE, "utf8");
    expect(source).toContain("<StackAcresFarmDynamic");
    expect(source).not.toMatch(/resolveStackAcresPrice|DEV_BYPASS|stackAcresFree/);
  });

  it("rate limits before the gate, on every route", () => {
    // The gate costs a database read, so it must sit behind the limiter.
    for (const path of gatedRoutes) {
      const source = handlerBody(path);
      const limiter = source.indexOf("enforceRateLimit(");
      const gate = gateCallIndex(source);
      expect(gate, `${path} must call the gate`).toBeGreaterThanOrEqual(0);
      // A handler whose first check is the shared write gate gets its limit from there.
      if (source.indexOf(WRITE_GATE) === gate && (limiter < 0 || gate < limiter)) continue;
      expect(limiter, `${path} must rate limit`).toBeGreaterThanOrEqual(0);
      expect(limiter).toBeLessThan(gate);
    }
  });

  it("limits before it gates inside the shared write gate, and refuses a suspended account", () => {
    const source = readFileSync("app/api/stackacres/write-gate.ts", "utf8");
    const limiter = source.indexOf("enforceRateLimit(");
    const gate = source.indexOf("stackAcresActionGate(");
    expect(limiter).toBeGreaterThanOrEqual(0);
    expect(limiter).toBeLessThan(gate);
    expect(source.indexOf("gate.banned")).toBeGreaterThan(gate);
    expect(source).toContain("stackacresLocked()");
  });

  it("never mints a session on any route", () => {
    for (const path of gatedRoutes) {
      expect(handlerBody(path)).not.toContain("readOrCreateSessionToken(");
    }
  });
});

describe("who the gate lets in", () => {
  it("refuses a caller with no session at all", async () => {
    expect(await tokenHasStackAcresAccess(null)).toBe(false);
    expect(await tokenHasStackAcresAccess("")).toBe(false);
  });

  it("refuses a real player who has not been granted access", async () => {
    const token = `stackacres-gate-fresh-${Math.random()}`;
    const profile = await ensureProfile(token);
    expect(profile.id).toBeTruthy();
    expect(await tokenHasStackAcresAccess(token)).toBe(false);
  });

  it("opens for a granted profile and shuts again when it is revoked", async () => {
    const token = `stackacres-gate-granted-${Math.random()}`;
    const profile = await ensureProfile(token);

    await linkProfileToUser(token, token);
    await setStackAcresAccess(profile.id, true);
    expect(await tokenHasStackAcresAccess(token)).toBe(true);

    await setStackAcresAccess(profile.id, false);
    expect(await tokenHasStackAcresAccess(token)).toBe(false);
  });

  it("grants access to one profile without opening it for another", async () => {
    const granted = `stackacres-gate-one-${Math.random()}`;
    const other = `stackacres-gate-two-${Math.random()}`;
    const grantedProfile = await ensureProfile(granted);
    await ensureProfile(other);

    await linkProfileToUser(granted, granted);
    await setStackAcresAccess(grantedProfile.id, true);
    expect(await tokenHasStackAcresAccess(granted)).toBe(true);
    expect(await tokenHasStackAcresAccess(other)).toBe(false);
  });

  it("refuses to grant access to a profile that does not exist", async () => {
    await expect(
      setStackAcresAccess("00000000-0000-4000-8000-000000000000", true),
    ).rejects.toThrow(/not found/i);
  });
});
