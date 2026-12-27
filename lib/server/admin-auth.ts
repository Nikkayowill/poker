import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { secondStepRequired } from "./admin-second-step";

export const ADMIN_SESSION_COOKIE = "river_room_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 4 * 60 * 60;

function safeTextEqual(first: string, second: string): boolean {
  const firstHash = createHash("sha256").update(first).digest();
  const secondHash = createHash("sha256").update(second).digest();
  return timingSafeEqual(firstHash, secondHash);
}

export function isAdminSecretValid(provided: string): boolean {
  const configured = process.env.ADMIN_SECRET;
  return Boolean(configured) && safeTextEqual(provided, configured!);
}

/** Turning two-step sign-in on ends every session that was opened with the key alone. */
function sessionSignature(payload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`river-room-admin${secondStepRequired() ? "-two-step" : ""}:${payload}`)
    .digest("base64url");
}

/** The cookie holds an expiry, a nonce and an HMAC, never the ADMIN_SECRET itself. */
export function createAdminSessionToken(now = Date.now()): string {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) throw new Error("Admin access is not configured.");
  const expiresAt = Math.floor(now / 1000) + ADMIN_SESSION_TTL_SECONDS;
  const payload = `${expiresAt}.${randomBytes(18).toString("base64url")}`;
  return `${payload}.${sessionSignature(payload, secret)}`;
}

export function verifyAdminSessionToken(token: string, now = Date.now()): boolean {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return false;
  const [expiresRaw, nonce, providedSignature, ...extra] = token.split(".");
  if (!expiresRaw || !nonce || !providedSignature || extra.length > 0) return false;
  const expiresAt = Number(expiresRaw);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(now / 1000)) return false;
  if (expiresAt > Math.floor(now / 1000) + ADMIN_SESSION_TTL_SECONDS) return false;
  const payload = `${expiresRaw}.${nonce}`;
  return safeTextEqual(providedSignature, sessionSignature(payload, secret));
}

/** The raw ADMIN_SECRET is accepted only by /api/admin/session, which swaps it for this short-lived cookie. */
export function isAdminAuthorized(request: NextRequest): boolean {
  const session = request.cookies.get(ADMIN_SESSION_COOKIE)?.value ?? "";
  return verifyAdminSessionToken(session);
}

export function isCronAuthorized(request: NextRequest): boolean {
  const configured = process.env.CRON_SECRET;
  if (!configured) return false;
  const provided = request.headers.get("authorization") ?? "";
  const providedHash = createHash("sha256").update(provided).digest();
  const configuredHash = createHash("sha256").update(`Bearer ${configured}`).digest();
  return timingSafeEqual(providedHash, configuredHash);
}
