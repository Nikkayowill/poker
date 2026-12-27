import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRegisteredProfile } from "@/lib/server/api-auth";
import { HISTORY_PAGE_SIZE, listHandHistory } from "@/lib/server/hand-archive-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(HISTORY_PAGE_SIZE),
  cursor: z.string().max(200).nullable().default(null),
});

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "history:list", 60, 60 * 1000);
  if (limited) return limited;

  try {
    const auth = await requireRegisteredProfile(
      request,
      "Create an account to keep and review your hand history.",
      "Sign in to review your hand history.",
    );
    if (auth.response) return auth.response;

    const parsed = querySchema.safeParse({
      limit: request.nextUrl.searchParams.get("limit") ?? undefined,
      cursor: request.nextUrl.searchParams.get("cursor") ?? null,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid history request." }, { status: 400 });
    }

    const page = await listHandHistory(auth.profile.id, parsed.data);
    return NextResponse.json(page);
  } catch (error) {
    console.error("history:list failed", error);
    return NextResponse.json({ error: "Could not load your hand history." }, { status: 500 });
  }
}
