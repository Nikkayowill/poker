import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { createServerSupabase } from "@/lib/supabase/server";
import { linkAuthenticatedUser } from "@/lib/server/link-account";
import { withRequestSessionCookie } from "@/lib/server/session";

const recovery = z.object({ email: z.email(), code: z.string().regex(/^\d{6,10}$/) });

export async function POST(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_NATIVE_RECOVERY_CODES !== "1") return new NextResponse(null, { status: 404 });
  if (request.headers.get("origin") !== request.nextUrl.origin ||
      request.headers.get("content-type") !== "application/json") {
    return new NextResponse(null, { status: 403 });
  }
  const limited = await enforceRateLimit(request, "auth:recovery-code", 5, 60_000);
  if (limited) return limited;
  const input = recovery.safeParse(await request.json().catch(() => null));
  if (!input.success) return new NextResponse(null, { status: 400 });
  try {
    const client = await createServerSupabase();
    if (!client) return new NextResponse(null, { status: 503 });
    const { data, error } = await client.auth.verifyOtp({
      type: "recovery", email: input.data.email, token: input.data.code,
    });
    if (error || !data.session) return new NextResponse(null, { status: 400 });
    const linked = await linkAuthenticatedUser(data.session.user.id, request);
    return withRequestSessionCookie(request, NextResponse.json({ verified: true }), linked.token);
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
