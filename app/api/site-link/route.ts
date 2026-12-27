import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { findProfileBySessionToken } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { addressedOrigin } from "@/lib/server/request-origin";
import {
  readSessionPersistence,
  readSessionToken,
  withSessionCookie,
  withSessionPreferenceCookie,
} from "@/lib/server/session";
import { askingSibling, openSiteTicket, readableBy, sealSiteTicket } from "@/lib/server/site-link";

export const runtime = "nodejs";

const claim = z.object({ ticket: z.string().min(1).max(2048) });

/** Asked by the other address: a ticket for the player signed in here, or null when there is none. */
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "site-link:ticket", 30, 60 * 1000);
  if (limited) return limited;

  const sibling = askingSibling(request);
  if (!sibling) return NextResponse.json({ error: "Not available." }, { status: 403 });

  try {
    const token = readSessionToken(request);
    const known = token ? await findProfileBySessionToken(token) : null;
    const ticket = token && known
      ? sealSiteTicket({ token, persistent: readSessionPersistence(request), audience: sibling })
      : null;
    return readableBy(NextResponse.json({ ticket }), sibling);
  } catch {
    return readableBy(NextResponse.json({ error: "Could not look for your player." }, { status: 503 }), sibling);
  }
}

/** Opens a ticket here. A player who is already here is never replaced. */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "site-link:claim", 30, 60 * 1000);
  if (limited) return limited;

  const parsed = claim.safeParse(await request.json().catch(() => null));
  const ticket = parsed.success ? openSiteTicket(parsed.data.ticket, addressedOrigin(request)) : null;
  if (!ticket) return NextResponse.json({ error: "That link has expired." }, { status: 400 });

  try {
    const current = readSessionToken(request);
    if (current && await findProfileBySessionToken(current)) return NextResponse.json({ linked: false });
  } catch {
    return NextResponse.json({ error: "Could not look for your player." }, { status: 503 });
  }

  return withSessionPreferenceCookie(
    withSessionCookie(NextResponse.json({ linked: true }), ticket.token, { persistent: ticket.persistent }),
    ticket.persistent,
  );
}
