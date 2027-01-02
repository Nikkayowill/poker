import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { confirmationPaths } from "@/lib/admin-access";
import {
  ADMIN_SESSION_COOKIE, ADMIN_SESSION_TTL_SECONDS, adminIdentity, createAdminSessionToken,
  isAdminAuthorized, revokeAdminSession, revokeAllAdminSessions,
} from "@/lib/server/admin-auth";
import {
  accountName, adminAccount, adminOrigin, enrollmentReady, matches, passkeyRequired,
} from "@/lib/server/admin-accounts";
import { recordAdminAction } from "@/lib/server/admin-audit";
import { adminAlert } from "@/lib/server/admin-alert";
import {
  ADMIN_CHALLENGE_COOKIE, ADMIN_CHALLENGE_TTL_SECONDS, actionBinding, beginPasskey, finishPasskey,
} from "@/lib/server/admin-second-step";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const bodySchema = z.union([
  z.strictObject({
    name: accountName.default("owner"), secret: z.string().min(1).max(4096),
    enrollmentKey: z.string().max(4096).optional(),
  }),
  z.strictObject({ response: z.record(z.string(), z.unknown()) }),
  z.strictObject({ confirm: z.enum(confirmationPaths), body: z.string().max(64000) }),
]);

function setCookie(response: NextResponse, name: string, value: string, maxAge: number) {
  response.cookies.set({
    name, value, httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/api/admin", maxAge,
  });
}

function failure(status: number, error: string) {
  return NextResponse.json({ authenticated: false, error }, { status });
}

function unavailable() {
  console.error("admin.authentication_unavailable");
  return failure(503, "Admin sign-in is unavailable. Check the server settings.");
}

async function failed(request: NextRequest) {
  await recordAdminAction(request, "admin.login_failed");
  adminAlert("failed");
  return failure(401, "Could not verify your credentials. Try again.");
}

async function openSession(request: NextRequest, verified?: { name: string; generation: string }) {
  const account = adminAccount(verified?.name)!;
  await revokeAdminSession(request);
  const token = await createAdminSessionToken(verified);
  await recordAdminAction(request, "admin.login", account.name);
  adminAlert("login");
  const response = NextResponse.json({ authenticated: true, name: account.name, role: account.role });
  setCookie(response, ADMIN_SESSION_COOKIE, token, ADMIN_SESSION_TTL_SECONDS);
  setCookie(response, ADMIN_CHALLENGE_COOKIE, "", 0);
  return response;
}

function challengeResponse(challenge: Awaited<ReturnType<typeof beginPasskey>>) {
  if (!challenge) return failure(409, "Could not start verification. Sign in again.");
  const response = NextResponse.json({ purpose: challenge.purpose, options: challenge.options });
  setCookie(response, ADMIN_CHALLENGE_COOKIE, challenge.token, ADMIN_CHALLENGE_TTL_SECONDS);
  return response;
}

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:session:read", 60, 60 * 1000);
  if (limited) return limited;
  try {
    if (!await isAdminAuthorized(request)) return failure(401, "Sign in again.");
    const { name, role } = adminIdentity(request)!;
    return NextResponse.json({ authenticated: true, name, role });
  } catch {
    return unavailable();
  }
}

export async function POST(request: NextRequest) {
  const origin = adminOrigin(request);
  if (!origin) return failure(403, "Open the admin console on www.stackchips.app.");
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const body = parsed.success ? parsed.data : null;
  const login = !body || "secret" in body;
  const limited = await enforceRateLimit(request, login ? "admin:session:create" : "admin:session:verify",
    login ? 8 : 60, login ? 15 * 60 * 1000 : 60 * 1000);
  if (limited) return limited;
  try {
    if (!body) return await failed(request);
    if ("confirm" in body) {
      if (!await isAdminAuthorized(request)) return failure(401, "Sign in again.");
      const identity = adminIdentity(request)!;
      if (identity.role !== "owner") return failure(403, "Owner access required.");
      if (!passkeyRequired()) return NextResponse.json({ local: true });
      const binding = actionBinding(identity.sessionId, body.confirm, body.body);
      return challengeResponse(await beginPasskey(adminAccount(identity.name)!, origin, "confirm", binding));
    }
    if ("response" in body) {
      const result = await finishPasskey(request, origin, body.response);
      if (!result) return await failed(request);
      if (result.kind === "login") return await openSession(request, result);
      if (result.kind === "registered") {
        await recordAdminAction(request, "admin.registered", result.name);
        adminAlert("registered");
      }
      const response = NextResponse.json(result);
      setCookie(response, ADMIN_CHALLENGE_COOKIE, "", 0);
      return response;
    }
    const account = adminAccount(body.name);
    if (!account || !matches(body.secret, account.secret)) return await failed(request);
    if (!passkeyRequired()) return await openSession(request);
    if (!enrollmentReady(account)) return unavailable();
    const challenge = await beginPasskey(account, origin, "login");
    if (challenge) return challengeResponse(challenge);
    if (!body.enrollmentKey) return NextResponse.json({ needsEnrollment: true });
    if (!matches(body.enrollmentKey, account.enrollmentKey)) return await failed(request);
    return challengeResponse(await beginPasskey(account, origin, "register"));
  } catch {
    return unavailable();
  }
}

export async function DELETE(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:session:clear", 30, 60 * 1000);
  if (limited) return limited;
  if (!adminOrigin(request)) return failure(403, "Invalid origin.");
  const response = NextResponse.json({ authenticated: false });
  try {
    if (request.nextUrl.searchParams.get("all") === "1") {
      if (!await isAdminAuthorized(request) || adminIdentity(request)?.role !== "owner") {
        return failure(403, "Owner access required.");
      }
      await revokeAllAdminSessions();
      await recordAdminAction(request, "admin.revoke_all");
      adminAlert("revoked");
    } else {
      await revokeAdminSession(request);
    }
  } catch {
    return unavailable();
  }
  setCookie(response, ADMIN_SESSION_COOKIE, "", 0);
  setCookie(response, ADMIN_CHALLENGE_COOKIE, "", 0);
  return response;
}
