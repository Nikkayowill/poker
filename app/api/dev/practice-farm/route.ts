import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_TTL_SECONDS, createAdminSessionToken } from "@/lib/server/admin-auth";
import { CHRONO_DELOREAN_ENABLED, setChronoDeloreanOffset } from "@/lib/server/chrono-delorean";
import { withSessionCookie } from "@/lib/server/session";
import { makePracticeFarm, nextSpring, practiceFarmAllowed } from "@/lib/server/stackacres-practice-farm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Opens a fresh practice farm in this browser. Only on a server started by `pnpm practice`, never a deployed one. */
export async function GET() {
  if (!practiceFarmAllowed()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const now = Date.now();
  const start = CHRONO_DELOREAN_ENABLED ? nextSpring(now) : now;
  const token = await makePracticeFarm(new Date(start));
  if (start !== now) await setChronoDeloreanOffset(token, start - now);
  // A relative address keeps a phone on the address it came in by.
  const response = withSessionCookie(new NextResponse(null, { status: 303, headers: { Location: "/games/stackacres" } }), token);
  // The time buttons ask for an admin session, and its usual cookie is not sent to /api/dev.
  if (process.env.ADMIN_SECRET) {
    response.cookies.set({
      name: ADMIN_SESSION_COOKIE, value: await createAdminSessionToken(), httpOnly: true, sameSite: "strict",
      path: "/api/dev", maxAge: ADMIN_SESSION_TTL_SECONDS,
    });
  }
  return response;
}
