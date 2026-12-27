import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";

const LEGACY_COOKIE_NAME = "river_session";
const HOST_COOKIE_NAME = "__Host-river_session";
const LEGACY_REMEMBER_COOKIE_NAME = "river_remember";
const HOST_REMEMBER_COOKIE_NAME = "__Host-river_remember";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeTextEqual(first: string, second: string): boolean {
  // Hash to a fixed length first: timingSafeEqual throws on a length mismatch, which would itself be an oracle.
  const firstHash = createHash("sha256").update(first).digest();
  const secondHash = createHash("sha256").update(second).digest();
  return timingSafeEqual(firstHash, secondHash);
}

function sessionSignature(uuid: string, secret: string): string {
  return createHmac("sha256", secret).update(`stackchips-session:${uuid}`).digest("base64url");
}

/**
 * With SESSION_SECRET set, a client can present a token the server issued but never mint one. Unset, tokens are
 * unsigned UUIDs.
 */
function signToken(uuid: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return uuid;
  return `${uuid}.${sessionSignature(uuid, secret)}`;
}

function verifyToken(value: string): string | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return UUID_PATTERN.test(value) ? value : null;
  const [uuid, signature, ...extra] = value.split(".");
  if (!uuid || !signature || extra.length > 0 || !UUID_PATTERN.test(uuid)) return null;
  return safeTextEqual(signature, sessionSignature(uuid, secret)) ? uuid : null;
}

export function sessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? HOST_COOKIE_NAME : LEGACY_COOKIE_NAME;
}

export function rememberCookieName(): string {
  return process.env.NODE_ENV === "production" ? HOST_REMEMBER_COOKIE_NAME : LEGACY_REMEMBER_COOKIE_NAME;
}

function cookieOptions(persistent: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(persistent ? { maxAge: COOKIE_MAX_AGE } : {}),
  };
}

function expireCookie(response: NextResponse, name: string): void {
  response.cookies.set(name, "", { ...cookieOptions(false), maxAge: 0 });
}

export function readSessionTokenFromCookies(
  get: (name: string) => string | undefined,
): string | null {
  const raw = get(sessionCookieName()) ?? null;
  return raw ? verifyToken(raw) : null;
}

export function readSessionToken(request: NextRequest): string | null {
  const raw = request.cookies.get(sessionCookieName())?.value ?? null;
  // Rejects malformed values before they reach a UUID comparison in Postgres.
  return raw ? verifyToken(raw) : null;
}

export function readOrCreateSessionToken(request: NextRequest): string {
  return readSessionToken(request) ?? randomUUID();
}

export function readSessionPersistence(request: NextRequest): boolean {
  return request.cookies.get(rememberCookieName())?.value !== "false";
}

export function withSessionCookie<T extends NextResponse>(
  response: T,
  token: string,
  options: { persistent?: boolean } = {},
): T {
  const persistent = options.persistent ?? true;
  response.cookies.set(sessionCookieName(), signToken(token), cookieOptions(persistent));
  return response;
}

export function withRequestSessionCookie<T extends NextResponse>(
  request: NextRequest,
  response: T,
  token: string,
): T {
  return withSessionCookie(response, token, { persistent: readSessionPersistence(request) });
}

export function withSessionPreferenceCookie<T extends NextResponse>(
  response: T,
  persistent: boolean,
): T {
  response.cookies.set(rememberCookieName(), String(persistent), cookieOptions(persistent));
  return response;
}

/**
 * This cookie is the credential gameplay routes trust; clearing only the provider's session would leave the next
 * person holding this profile.
 */
export function withoutSessionCookie<T extends NextResponse>(response: T): T {
  for (const name of new Set([
    HOST_COOKIE_NAME,
    LEGACY_COOKIE_NAME,
    HOST_REMEMBER_COOKIE_NAME,
    LEGACY_REMEMBER_COOKIE_NAME,
  ])) {
    expireCookie(response, name);
  }
  return response;
}
