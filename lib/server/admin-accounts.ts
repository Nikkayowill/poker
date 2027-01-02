import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { addressedOrigin } from "./request-origin";
import { z } from "zod";
import { STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";
import type { NextRequest } from "next/server";

export const accountName = z.string().regex(/^[a-z0-9_-]{1,40}$/);
const staff = z.array(z.strictObject({
  name: accountName.refine((name) => name !== "owner"),
  role: z.enum(["admin", "moderator"]),
  secret: z.string().min(32),
  enrollmentKey: z.string().min(32),
}));

export function digest(text: string) {
  return createHash("sha256").update(text).digest("base64url");
}

export function matches(a: string, b: string) {
  return Boolean(b) && timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
}

export function adminAccount(name = "owner") {
  const owner = {
    name: "owner", role: "owner" as const, secret: process.env.ADMIN_SECRET ?? "",
    enrollmentKey: process.env.ADMIN_ENROLLMENT_KEY ?? "",
  };
  if (!owner.secret || !owner.secret.trim()) return null;
  const roster = [owner, ...staff.parse(JSON.parse(process.env.ADMIN_STAFF || "[]"))];
  if (new Set(roster.map((a) => a.name)).size !== roster.length) throw new Error("Duplicate admin account.");
  const account = roster.find((a) => a.name === name);
  if (!account) return null;
  // Password or permission changes invalidate sessions, without losing the passkey.
  const version = digest(JSON.stringify(account));
  const credentialKey = "admin:v2:credential:" + digest(name + ":" + account.enrollmentKey);
  return { ...account, version, credentialKey };
}
export type AdminAccount = NonNullable<ReturnType<typeof adminAccount>>;

export function passkeyRequired() {
  return process.env.NODE_ENV === "production" || Boolean(process.env.ADMIN_ENROLLMENT_KEY || process.env.ADMIN_STAFF)
    || process.env.ADMIN_LOCAL_PASSWORD_ONLY !== "1";
}

export function enrollmentReady(account: AdminAccount) {
  return account.enrollmentKey.trim().length >= 32 && account.enrollmentKey !== account.secret;
}

// The farm, previews and arbitrary Host headers are not relying parties.
export function adminOrigin(request: NextRequest) {
  const origin = process.env.NODE_ENV === "production" ? STACKCHIPS_ORIGIN : addressedOrigin(request);
  const url = new URL(origin);
  if (process.env.NODE_ENV === "production" && request.headers.get("host") !== url.host) return null;
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production" && process.env.NODE_ENV === "production") return null;
  if (request.method !== "GET" && passkeyRequired() && request.headers.get("origin") !== origin) return null;
  return url;
}
