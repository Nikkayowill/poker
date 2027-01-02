import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  ADMIN_SESSION_COOKIE, ADMIN_SESSION_TTL_SECONDS, createAdminSessionToken,
  isAdminAuthorized, revokeAdminSession, revokeAllAdminSessions, sessionGeneration,
} from "./admin-auth";
import { ADMIN_IDLE_SECONDS } from "@/lib/admin-access";

function request(token: string) {
  return new NextRequest("https://stackchips.test/api/admin/profiles", {
    headers: { cookie: ADMIN_SESSION_COOKIE + "=" + token },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("ADMIN_SECRET", "admin-test-secret");
  vi.stubEnv("ADMIN_LOCAL_PASSWORD_ONLY", "1");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("only accepts server-issued tokens and invalidates them on key rotation", async () => {
  const token = await createAdminSessionToken();
  expect(token).not.toContain("admin-test-secret");
  expect(await isAdminAuthorized(request(token))).toBe(true);
  expect(await isAdminAuthorized(request("a".repeat(43)))).toBe(false);
  expect(await isAdminAuthorized(request("admin-test-secret"))).toBe(false);
  vi.stubEnv("ADMIN_SECRET", "new-secret");
  expect(await isAdminAuthorized(request(token))).toBe(false);
  vi.stubEnv("ADMIN_SECRET", "");
  await expect(createAdminSessionToken()).rejects.toThrow();
});

it("expires at 15 idle minutes and stays active only up to the absolute limit", async () => {
  const idle = request(await createAdminSessionToken());
  const active = request(await createAdminSessionToken());
  for (let t = 0; t < ADMIN_SESSION_TTL_SECONDS; t += ADMIN_IDLE_SECONDS / 2) {
    expect(await isAdminAuthorized(active)).toBe(true);
    vi.advanceTimersByTime(ADMIN_IDLE_SECONDS * 500);
    if (t === ADMIN_IDLE_SECONDS / 2) expect(await isAdminAuthorized(idle)).toBe(false);
  }
  expect(await isAdminAuthorized(active)).toBe(false);
});

it("revokes individual cookies and all active sessions including pending sign-ins", async () => {
  const first = request(await createAdminSessionToken());
  const second = request(await createAdminSessionToken());
  const generation = await sessionGeneration();
  await revokeAdminSession(first);
  expect(await isAdminAuthorized(first)).toBe(false);
  expect(await isAdminAuthorized(second)).toBe(true);
  await revokeAllAdminSessions();
  expect(await isAdminAuthorized(second)).toBe(false);
  const late = await createAdminSessionToken({ name: "owner", generation });
  expect(await isAdminAuthorized(request(late))).toBe(false);
});

it("refuses password-only local sessions once enrollment is enabled", async () => {
  const old = request(await createAdminSessionToken());
  vi.stubEnv("ADMIN_LOCAL_PASSWORD_ONLY", "");
  expect(await isAdminAuthorized(old)).toBe(false);
});
