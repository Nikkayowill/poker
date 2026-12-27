import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  createAdminSessionToken,
  isAdminAuthorized,
  isAdminSecretValid,
} from "@/lib/server/admin-auth";
import { recordAdminAction } from "@/lib/server/admin-audit";
import {
  ADMIN_CHALLENGE_COOKIE,
  ADMIN_CHALLENGE_TTL_SECONDS,
  adminPhoneEnding,
  checkAdminCode,
  createAdminChallenge,
  secondStepRequired,
  sendAdminCode,
  verifyAdminChallenge,
} from "@/lib/server/admin-second-step";
import { checkRateLimit, enforceRateLimit, rateLimited } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const bodySchema = z.union([
  z.strictObject({ secret: z.string().min(1).max(4096) }),
  z.strictObject({ code: z.string().trim().regex(/^\d{4,10}$/) }),
]);

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function setCookie(response: NextResponse, name: string, value: string, maxAge: number) {
  response.cookies.set({
    name,
    value,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/admin",
    maxAge,
  });
}

async function openSession(request: NextRequest): Promise<NextResponse> {
  await recordAdminAction(request, "admin.login");
  const response = NextResponse.json({ authenticated: true });
  setCookie(response, ADMIN_SESSION_COOKIE, createAdminSessionToken(), ADMIN_SESSION_TTL_SECONDS);
  setCookie(response, ADMIN_CHALLENGE_COOKIE, "", 0);
  return response;
}

/** The key was right. Text the code, and remember only that this browser got this far. */
async function startSecondStep(request: NextRequest): Promise<NextResponse> {
  // One count for everyone, not per address: there is one phone, and each text costs money.
  const sends = await checkRateLimit("admin:code:send", 5, FIFTEEN_MINUTES);
  if (!sends.ok) return rateLimited(sends.retryAfterSeconds);
  try {
    await sendAdminCode();
  } catch (error) {
    console.error("admin.code_send_failed", { message: error instanceof Error ? error.message : "unknown" });
    await recordAdminAction(request, "admin.code_send_failed");
    return NextResponse.json({ error: "The code could not be sent. Check the Twilio settings, then try again." }, { status: 503 });
  }
  await recordAdminAction(request, "admin.code_sent");
  const response = NextResponse.json({ authenticated: false, codeSent: true, phoneEnding: adminPhoneEnding() });
  setCookie(response, ADMIN_CHALLENGE_COOKIE, createAdminChallenge(), ADMIN_CHALLENGE_TTL_SECONDS);
  return response;
}

async function finishSecondStep(request: NextRequest, code: string): Promise<NextResponse> {
  if (!secondStepRequired() || !verifyAdminChallenge(request.cookies.get(ADMIN_CHALLENGE_COOKIE)?.value ?? "")) {
    return NextResponse.json({ error: "That took too long. Enter the admin key again.", restart: true }, { status: 401 });
  }
  const tries = await checkRateLimit("admin:code:check", 10, FIFTEEN_MINUTES);
  if (!tries.ok) return rateLimited(tries.retryAfterSeconds);
  let approved: boolean;
  try {
    approved = await checkAdminCode(code);
  } catch (error) {
    console.error("admin.code_check_failed", { message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: "The code could not be checked. Try again in a moment." }, { status: 503 });
  }
  if (!approved) {
    await recordAdminAction(request, "admin.code_failed");
    return NextResponse.json({ error: "That code is wrong or has expired." }, { status: 401 });
  }
  return openSession(request);
}

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:session:read", 60, 60 * 1000);
  if (limited) return limited;

  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true });
}

export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const given = parsed.success ? parsed.data : null;
  const code = given && "code" in given ? given.code : null;
  // Codes have their own count, so mistyping one does not use up tries at the key.
  const limited = await enforceRateLimit(request, code === null ? "admin:session:create" : "admin:session:code", 8, FIFTEEN_MINUTES);
  if (limited) return limited;
  if (code !== null) return finishSecondStep(request, code);
  if (!given || !("secret" in given) || !isAdminSecretValid(given.secret)) {
    await recordAdminAction(request, "admin.login_failed");
    return NextResponse.json({ error: "Invalid admin key." }, { status: 401 });
  }
  return secondStepRequired() ? startSecondStep(request) : openSession(request);
}

export async function DELETE(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:session:clear", 30, 60 * 1000);
  if (limited) return limited;

  const response = NextResponse.json({ authenticated: false });
  setCookie(response, ADMIN_SESSION_COOKIE, "", 0);
  setCookie(response, ADMIN_CHALLENGE_COOKIE, "", 0);
  return response;
}
