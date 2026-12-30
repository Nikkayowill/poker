import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { linkAuthenticatedUser } from "@/lib/server/link-account";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { withRequestSessionCookie } from "@/lib/server/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

const bodySchema = z.object({ tokenHash: z.string().min(1).max(200) });

/**
 * Signs in with the token from a reset email. It works from any browser, unlike a code exchange. It is a POST so a
 * mail scanner that opens the link can't use the token up.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "auth:recovery-link", 10, 60 * 1000);
  if (limited) return limited;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  try {
    const supabase = await createServerSupabase();
    if (!supabase) return new NextResponse(null, { status: 503 });
    const { data, error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: parsed.data.tokenHash });
    if (error || !data.session) {
      console.error("auth.recovery_link_failed", { status: error?.status, code: error?.code });
      return new NextResponse(null, { status: 400 });
    }
    const linked = await linkAuthenticatedUser(data.session.user.id, request);
    return withRequestSessionCookie(request, NextResponse.json({ verified: true }), linked.token);
  } catch (error) {
    console.error("auth.recovery_link_failed", { message: error instanceof Error ? error.message : "unknown" });
    return new NextResponse(null, { status: 503 });
  }
}
