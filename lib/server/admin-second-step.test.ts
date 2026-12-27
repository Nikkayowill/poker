import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/session/route";
import { ADMIN_SESSION_COOKIE, createAdminSessionToken, verifyAdminSessionToken } from "./admin-auth";
import { ADMIN_CHALLENGE_COOKIE, ADMIN_CHALLENGE_TTL_SECONDS, createAdminChallenge, secondStepRequired, verifyAdminChallenge } from "./admin-second-step";

const SECRET = "admin-test-secret";
const PHONE = "+15555550142";
const sent: { url: string; body: URLSearchParams }[] = [];
let answer: { status: number; body: unknown };

function post(body: unknown, cookies: Record<string, string> = {}) {
  return POST(new NextRequest("http://localhost/api/admin/session", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { cookie: Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ") },
  }));
}

function turnOn() {
  vi.stubEnv("TWILIO_ACCOUNT_SID", `AC${"a".repeat(32)}`);
  vi.stubEnv("TWILIO_AUTH_TOKEN", "token");
  vi.stubEnv("TWILIO_VERIFY_SERVICE_SID", `VA${"b".repeat(32)}`);
  vi.stubEnv("ADMIN_PHONE", PHONE);
}

beforeEach(() => {
  for (const name of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_VERIFY_SERVICE_SID", "ADMIN_PHONE"]) vi.stubEnv(name, "");
  vi.stubEnv("ADMIN_SECRET", SECRET);
  globalThis.__riverRoomRateLimits?.clear();
  sent.length = 0;
  answer = { status: 201, body: { status: "pending" } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, body: init.body as URLSearchParams });
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  }));
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("without the Twilio settings", () => {
  it("signs in with the key alone and sends nothing", async () => {
    const response = await post({ secret: SECRET });
    expect(response.cookies.get(ADMIN_SESSION_COOKIE)?.value).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it("does not accept a code in place of the key", async () => {
    expect((await post({ code: "123456" }, { [ADMIN_CHALLENGE_COOKIE]: createAdminChallenge() })).status).toBe(401);
  });
});

describe("with the Twilio settings", () => {
  beforeEach(turnOn);

  it("texts a code for the right key, and opens no session yet", async () => {
    const response = await post({ secret: SECRET });
    expect(await response.json()).toEqual({ authenticated: false, codeSent: true, phoneEnding: "42" });
    expect(response.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
    expect(sent[0].url).toMatch(/\/Verifications$/);
    expect(sent[0].body.get("To")).toBe(PHONE);
  });

  it("sends nothing for a wrong key", async () => {
    expect((await post({ secret: "wrong" })).status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it("opens a session for the right code after the key", async () => {
    const challenge = (await post({ secret: SECRET })).cookies.get(ADMIN_CHALLENGE_COOKIE)!.value;
    answer = { status: 200, body: { status: "approved" } };
    const response = await post({ code: "123456" }, { [ADMIN_CHALLENGE_COOKIE]: challenge });
    expect(verifyAdminSessionToken(response.cookies.get(ADMIN_SESSION_COOKIE)!.value)).toBe(true);
    expect(sent[1].body.get("Code")).toBe("123456");
  });

  it("refuses a code without the key first, and never asks Twilio", async () => {
    answer = { status: 200, body: { status: "approved" } };
    expect((await post({ code: "123456" })).status).toBe(401);
    expect((await post({ code: "123456" }, { [ADMIN_CHALLENGE_COOKIE]: "1.a.b" })).status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it.each([
    ["wrong", { status: 200, body: { status: "pending" } }, 401],
    ["used or expired", { status: 404, body: {} }, 401],
    ["uncheckable", { status: 500, body: {} }, 503],
  ])("refuses a %s code", async (_name, reply, status) => {
    answer = reply;
    const response = await post({ code: "123456" }, { [ADMIN_CHALLENGE_COOKIE]: createAdminChallenge() });
    expect(response.status).toBe(status);
    expect(response.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
  });

  it("lets nobody in when the text cannot be sent", async () => {
    answer = { status: 401, body: {} };
    const response = await post({ secret: SECRET });
    expect(response.status).toBe(503);
    expect(response.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
  });

  it("stops texting after five in fifteen minutes", async () => {
    for (let i = 0; i < 5; i += 1) expect((await post({ secret: SECRET })).status).toBe(200);
    expect((await post({ secret: SECRET })).status).toBe(429);
    expect(sent).toHaveLength(5);
  });

  it("does not take the challenge as a session", () => {
    expect(verifyAdminSessionToken(createAdminChallenge())).toBe(false);
  });
});

it("stays locked when only some settings are there", async () => {
  vi.stubEnv("ADMIN_PHONE", PHONE);
  expect(secondStepRequired()).toBe(true);
  const response = await post({ secret: SECRET });
  expect(response.status).toBe(503);
  expect(response.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
});

it("ends sessions opened with the key alone once it is turned on", () => {
  const before = createAdminSessionToken();
  expect(verifyAdminSessionToken(before)).toBe(true);
  turnOn();
  expect(verifyAdminSessionToken(before)).toBe(false);
});

it("lets a challenge expire", () => {
  const now = 1_800_000_000_000;
  const challenge = createAdminChallenge(now);
  expect(verifyAdminChallenge(challenge, now)).toBe(true);
  expect(verifyAdminChallenge(challenge, now + ADMIN_CHALLENGE_TTL_SECONDS * 1000)).toBe(false);
});
