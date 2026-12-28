import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import type { NextRequest, NextResponse } from "next/server";
import { addressedOrigin } from "@/lib/server/request-origin";
import { siblingOrigin } from "@/lib/stackacres/site";

/**
 * Carries a player between www.stackchips.app and the farm's own address. The session cookie is locked to one
 * address, so the page asks the other address for a ticket and hands it to its own server, which opens the ticket
 * and sets the same session there. The ticket is encrypted, so page script never sees the session.
 */

const TICKET_LIFETIME_MS = 60_000;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export interface SiteTicket {
  token: string;
  persistent: boolean;
  /** The only origin that may open it. */
  audience: string;
}

const localSecret = randomBytes(32).toString("hex");

function ticketKey(): Buffer {
  // The service key keeps this working if SESSION_SECRET is missing. With neither, everything is in one process.
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || localSecret;
  return createHash("sha256").update(`stackacres-site-ticket:${secret}`).digest();
}

export function sealSiteTicket(ticket: SiteTicket, now = Date.now()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", ticketKey(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify({ ...ticket, expires: now + TICKET_LIFETIME_MS }), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function openSiteTicket(sealed: string, audience: string, now = Date.now()): SiteTicket | null {
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", ticketKey(), raw.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    const body = Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
    const { token, persistent, audience: intended, expires } = JSON.parse(body.toString("utf8"));
    if (intended !== audience || typeof token !== "string" || !(expires > now)) return null;
    return { token, persistent: persistent !== false, audience };
  } catch {
    return null;
  }
}

/** The other address, when it is the one asking. Null for every other origin. */
export function askingSibling(request: NextRequest): string | null {
  const asking = request.headers.get("origin");
  return asking && siblingOrigin(asking) === addressedOrigin(request) ? asking : null;
}

/** Lets the other address, and nobody else, read this answer. */
export function readableBy<T extends NextResponse>(response: T, origin: string): T {
  response.headers.set("Access-Control-Allow-Origin", origin);
  response.headers.set("Access-Control-Allow-Credentials", "true");
  response.headers.set("Vary", "Origin");
  return response;
}
