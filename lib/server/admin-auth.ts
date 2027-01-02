import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { ADMIN_IDLE_SECONDS, type AdminRole } from "@/lib/admin-access";
import { adminAccount, adminOrigin, digest, enrollmentReady, passkeyRequired } from "./admin-accounts";
import { putAdminRecord, readAdminRecord, takeAdminRecord } from "./admin-store";

export const ADMIN_SESSION_COOKIE = "river_room_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 4 * 60 * 60;
const GENERATION_KEY = "admin:v2:generation";

export function randomToken() {
  return randomBytes(32).toString("base64url");
}

interface Session {
  name: string;
  version: string;
  generation: string;
  expiresAt: number;
  passkey: boolean;
}

export interface AdminIdentity {
  name: string;
  role: AdminRole;
  sessionId: string;
}
const identities = new WeakMap<NextRequest, AdminIdentity>();
export function adminIdentity(request: NextRequest) {
  return identities.get(request);
}

function sessionKey(token: string) {
  return "admin:v2:session:" + digest(token);
}

export async function sessionGeneration() {
  let value = await readAdminRecord<string>(GENERATION_KEY);
  if (!value) {
    await putAdminRecord(GENERATION_KEY, randomToken(), undefined, true);
    value = await readAdminRecord<string>(GENERATION_KEY);
  }
  if (!value) throw new Error("Admin session store unavailable.");
  return value;
}

// Opaque bearer token. No password or signing key can mint a valid session
// without a server record. The no-argument form is for local practice only.
export async function createAdminSessionToken(verified?: { name: string; generation: string }) {
  const account = adminAccount(verified?.name);
  if (!account || (!verified && process.env.NODE_ENV === "production")) throw new Error("Admin sign-in required.");
  const token = randomToken();
  const session: Session = {
    name: account.name, version: account.version, passkey: Boolean(verified),
    generation: verified?.generation ?? await sessionGeneration(),
    expiresAt: Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000,
  };
  await putAdminRecord(sessionKey(token), session, ADMIN_IDLE_SECONDS);
  return token;
}

export async function isAdminAuthorized(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token || !/^[\w-]{43}$/.test(token) || !adminOrigin(request)) return false;
  const sessionId = sessionKey(token);
  const [session, generation] = await Promise.all([
    readAdminRecord<Session>(sessionId, ADMIN_IDLE_SECONDS), readAdminRecord<string>(GENERATION_KEY),
  ]);
  if (!session || !generation || session.generation !== generation || session.expiresAt <= Date.now()) return false;
  const account = adminAccount(session.name);
  if (!account || account.version !== session.version) return false;
  if (process.env.NODE_ENV === "production" && (!session.passkey || !enrollmentReady(account))) return false;
  if (passkeyRequired() && request.nextUrl.pathname.startsWith("/api/admin/") && !session.passkey) return false;
  identities.set(request, { name: session.name, role: account.role, sessionId });
  return true;
}

export async function revokeAdminSession(request: NextRequest) {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (token) await takeAdminRecord(sessionKey(token));
}

export async function revokeAllAdminSessions() {
  await putAdminRecord(GENERATION_KEY, randomToken());
}

export function isCronAuthorized(request: NextRequest): boolean {
  const configured = process.env.CRON_SECRET;
  if (!configured) return false;
  const provided = request.headers.get("authorization") ?? "";
  const providedHash = createHash("sha256").update(provided).digest();
  const configuredHash = createHash("sha256").update(`Bearer ${configured}`).digest();
  return timingSafeEqual(providedHash, configuredHash);
}
