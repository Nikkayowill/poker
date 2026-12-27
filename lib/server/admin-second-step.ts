import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";

/**
 * The second step of admin sign-in: a code texted to ADMIN_PHONE by Twilio Verify, which makes the code, sends it and
 * checks it. Nothing here ever sees or stores one.
 */

export const ADMIN_CHALLENGE_COOKIE = "stackchips_admin_challenge";
/** As long as a Twilio Verify code lasts. */
export const ADMIN_CHALLENGE_TTL_SECONDS = 10 * 60;

const TIMEOUT_MS = 10_000;

interface SecondStepConfig {
  accountSid: string;
  authToken: string;
  serviceSid: string;
  phone: string;
}

function settings(): SecondStepConfig {
  const read = (name: string) => process.env[name]?.trim() ?? "";
  return {
    accountSid: read("TWILIO_ACCOUNT_SID"),
    authToken: read("TWILIO_AUTH_TOKEN"),
    serviceSid: read("TWILIO_VERIFY_SERVICE_SID"),
    phone: read("ADMIN_PHONE").replace(/[\s().-]/g, ""),
  };
}

/** Off only when none of the four settings exist. A typo or a missing one must lock the door, not open it. */
export function secondStepRequired(): boolean {
  return Object.values(settings()).some(Boolean);
}

function config(): SecondStepConfig | null {
  const found = settings();
  const valid = /^AC[0-9a-f]{32}$/i.test(found.accountSid)
    && /^VA[0-9a-f]{32}$/i.test(found.serviceSid)
    && /^\+[1-9]\d{7,14}$/.test(found.phone)
    && found.authToken !== "";
  return valid ? found : null;
}

export function adminPhoneEnding(): string {
  return settings().phone.slice(-2);
}

async function twilio(path: "Verifications" | "VerificationCheck", body: Record<string, string>): Promise<{ status: number; result: string }> {
  const found = config();
  if (!found) throw new Error("Admin two-step sign-in is not set up correctly.");
  const response = await fetch(`https://verify.twilio.com/v2/Services/${found.serviceSid}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${found.accountSid}:${found.authToken}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: found.phone, ...body }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const answer = (await response.json().catch(() => null)) as { status?: unknown } | null;
  return { status: response.status, result: typeof answer?.status === "string" ? answer.status : "" };
}

/** Throws when the text could not be sent. */
export async function sendAdminCode(): Promise<void> {
  const { status, result } = await twilio("Verifications", { Channel: "sms" });
  if (status !== 201 || result !== "pending") throw new Error(`Twilio did not send the admin code (${status}).`);
}

/** False for a wrong, used or expired code. Throws when Twilio could not say. */
export async function checkAdminCode(code: string): Promise<boolean> {
  const { status, result } = await twilio("VerificationCheck", { Code: code });
  // Twilio forgets a code once it is used or expired, and answers 404. 429 is too many wrong tries.
  if (status === 404 || status === 429) return false;
  if (status < 200 || status >= 300) throw new Error(`Twilio did not check the admin code (${status}).`);
  return result === "approved";
}

function sign(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`stackchips-admin-challenge:${payload}`).digest();
}

/** Proof that this browser gave the admin key. It opens nothing but the code step. */
export function createAdminChallenge(now = Date.now()): string {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) throw new Error("Admin access is not configured.");
  const payload = `${Math.floor(now / 1000) + ADMIN_CHALLENGE_TTL_SECONDS}.${randomBytes(18).toString("base64url")}`;
  return `${payload}.${sign(payload, secret).toString("base64url")}`;
}

export function verifyAdminChallenge(token: string, now = Date.now()): boolean {
  const secret = process.env.ADMIN_SECRET;
  const [expiresRaw, nonce, signature, ...extra] = token.split(".");
  if (!secret || !expiresRaw || !nonce || !signature || extra.length > 0) return false;
  const left = Number(expiresRaw) - Math.floor(now / 1000);
  if (!Number.isSafeInteger(left) || left <= 0 || left > ADMIN_CHALLENGE_TTL_SECONDS) return false;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(`${expiresRaw}.${nonce}`, secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
