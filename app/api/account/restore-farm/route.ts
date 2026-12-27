import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { adminClient } from "@/lib/server/supabase-admin";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const limited = await enforceRateLimit(request, "account:restore-farm", 5, 60_000);
  if (limited) return limited;
  try {
    const token = readSessionToken(request);
    const client = await createServerSupabase();
    const db = adminClient();
    if (!client || !db) return new NextResponse(null, { status: 503 });
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user || user.is_anonymous || !token) return new NextResponse(null, { status: 401 });
    const { data, error } = await db.rpc("restore_live_farm", { p_user_id: user.id, p_token: token });
    if (error) throw error;
    return NextResponse.json({ restored: data === true });
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
