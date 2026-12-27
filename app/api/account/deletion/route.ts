import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { adminClient } from "@/lib/server/supabase-admin";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin ||
      request.headers.get("x-request-account-deletion") !== "confirm") {
    return NextResponse.json({ error: "Invalid request." }, { status: 403 });
  }
  const limited = await enforceRateLimit(request, "account:deletion", 5, 60_000);
  if (limited) return limited;

  const unavailable = () => NextResponse.json({ error: "Please try again later." }, { status: 503 });
  try {
    const db = adminClient();
    const auth = await createServerSupabase();
    if (!db || !auth) return unavailable();
    const { data, error } = await auth.auth.getUser();
    if (error || !data.user || data.user.is_anonymous) {
      return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    }
    // A repeat request must preserve the original queue position.
    const result = await db.from("account_deletion_requests").insert({ user_id: data.user.id });
    if (result.error && result.error.code !== "23505") return unavailable();
    return NextResponse.json({ queued: true }, { status: 202 });
  } catch {
    return unavailable();
  }
}
