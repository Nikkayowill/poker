import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DELETE as lockAll } from "@/app/api/admin/session/all/route";
import { GET, POST } from "@/app/api/admin/session/route";
import { ADMIN_SESSION_COOKIE, createAdminSessionToken, sessionGeneration } from "./admin-auth";
import { ADMIN_CHALLENGE_COOKIE, ADMIN_CHALLENGE_TTL_SECONDS } from "./admin-second-step";
import { adminAccount, passkeyRequired } from "./admin-accounts";
import { putAdminRecord, readAdminRecord } from "./admin-store";

const secret = "admin-test-secret";
const enrollmentKey = "separate-enrollment-key-for-tests";
const origin = "https://www.stackchips.app";

function post(body: unknown, cookie = "", from = origin) {
  return POST(new NextRequest(origin + "/api/admin/session", {
    method: "POST", body: JSON.stringify(body),
    headers: { cookie, origin: from, host: "www.stackchips.app" },
  }));
}

beforeEach(() => {
  vi.stubEnv("ADMIN_SECRET", secret);
  vi.stubEnv("ADMIN_ENROLLMENT_KEY", enrollmentKey);
  globalThis.__riverRoomRateLimits?.clear();
  globalThis.__stackchipsLocalAdmin?.clear();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("does not let first arrival or a leaked password enroll a device", async () => {
  expect((await post({ secret: "wrong", enrollmentKey })).status).toBe(401);
  expect((await post({ secret, enrollmentKey: "wrong" })).status).toBe(401);
  const start = await post({ secret });
  expect(await start.json()).toEqual({ needsEnrollment: true });
  expect(start.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
  expect(start.cookies.get(ADMIN_CHALLENGE_COOKIE)).toBeUndefined();
  expect((await post({ secret, enrollmentKey }, "", "https://farm.stackchips.app")).status).toBe(403);
});

it("requires a separate enrollment key and never downgrades production to password only", async () => {
  vi.stubEnv("ADMIN_LOCAL_PASSWORD_ONLY", "1");
  vi.stubEnv("ADMIN_ENROLLMENT_KEY", "");
  vi.stubEnv("NODE_ENV", "production");
  expect(passkeyRequired()).toBe(true);
  expect((await post({ secret })).status).toBe(503);
  vi.stubEnv("ADMIN_ENROLLMENT_KEY", enrollmentKey);
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  expect((await post({ secret, enrollmentKey })).status).toBe(503);
  await expect(createAdminSessionToken()).rejects.toThrow();
});

it("requires user verification, consumes failed challenges and rejects replay", async () => {
  const start = await post({ secret, enrollmentKey });
  const { options, purpose } = await start.json();
  expect(purpose).toBe("register");
  expect(options.authenticatorSelection.userVerification).toBe("required");
  expect(options.rp.id).toBe("www.stackchips.app");
  expect(start.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
  const cookie = start.cookies.get(ADMIN_CHALLENGE_COOKIE)!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.sameSite).toBe("strict");
  expect(cookie.maxAge).toBe(ADMIN_CHALLENGE_TTL_SECONDS);
  for (let i = 0; i < 2; i++) {
    const bad = await post({ response: {} }, cookie.name + "=" + cookie.value);
    expect(bad.status).toBe(401);
    expect(bad.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
  }
  expect([...globalThis.__stackchipsLocalAdmin!.keys()].some((k) => k.includes(":challenge:"))).toBe(false);
});

it("protects the original credential even if two enrollments race", async () => {
  const key = adminAccount()!.credentialKey;
  expect(await putAdminRecord(key, { id: "first" }, undefined, true)).toBe(true);
  expect(await putAdminRecord(key, { id: "second" }, undefined, true)).toBe(false);
  expect(await readAdminRecord(key)).toEqual({ id: "first" });
  const login = await post({ secret, enrollmentKey });
  const { purpose, options } = await login.json();
  expect(purpose).toBe("login");
  expect(options.allowCredentials[0].id).toBe("first");
  expect(options.userVerification).toBe("required");
  expect(login.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
});

it("rejects confirmation without a current owner session", async () => {
  const confirm = { confirm: "/api/admin/gold/adjust", body: "{}" };
  expect((await post(confirm)).status).toBe(401);
  vi.stubEnv("ADMIN_STAFF", JSON.stringify([{ name: "helper", role: "moderator", secret: "a".repeat(32), enrollmentKey }]));
  const token = await createAdminSessionToken({ name: "helper", generation: await sessionGeneration() });
  expect((await post(confirm, ADMIN_SESSION_COOKIE + "=" + token)).status).toBe(403);
});

it("only the owner can revoke every admin session", async () => {
  vi.stubEnv("ADMIN_STAFF", JSON.stringify([{ name: "staff", role: "admin", secret: "c".repeat(32), enrollmentKey }]));
  const generation = await sessionGeneration();
  const staff = await createAdminSessionToken({ name: "staff", generation });
  const owner = await createAdminSessionToken({ name: "owner", generation });
  const request = (token: string, method: "GET" | "DELETE") => new NextRequest(
    origin + (method === "GET" ? "/api/admin/session" : "/api/admin/session/all"),
    { method, headers: { origin, cookie: ADMIN_SESSION_COOKIE + "=" + token } },
  );
  expect((await lockAll(request(staff, "DELETE"))).status).toBe(403);
  expect((await GET(request(owner, "GET"))).status).toBe(200);
  expect((await lockAll(request(owner, "DELETE"))).status).toBe(200);
  expect((await GET(request(staff, "GET"))).status).toBe(401);
  expect((await GET(request(owner, "GET"))).status).toBe(401);
});
