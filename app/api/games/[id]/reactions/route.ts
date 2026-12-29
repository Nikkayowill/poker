import { RealtimeChannel } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadGameWithTimeouts } from "@/lib/server/game-store";
import { isBanned } from "@/lib/server/profile-store";
import { checkRateLimit, enforceRateLimit, rateLimited } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { adminClient } from "@/lib/server/supabase-admin";
import { settleTournamentIfDecided } from "@/lib/server/tournament-settlement";
import {
  PLAYER_REACTION,
  REACTION_COOLDOWN_MS,
  isReactionId,
  reactionChannelName,
} from "@/lib/game/reaction-channel";

export const runtime = "nodejs";

const bodySchema = z.object({ reactionId: z.string() });
const paramsSchema = z.object({ id: z.string().uuid() });

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await enforceRateLimit(request, "games:reaction", 40, 10 * 1000);
  if (limited) return limited;

  const ownerToken = readSessionToken(request);
  if (!ownerToken) return NextResponse.json({ error: "Your table session expired." }, { status: 401 });
  if (await isBanned(ownerToken)) {
    return NextResponse.json({ error: "Your account has been suspended." }, { status: 403 });
  }

  const paramsParsed = paramsSchema.safeParse(await context.params);
  if (!paramsParsed.success) return NextResponse.json({ error: "Table not found." }, { status: 404 });
  const { id } = paramsParsed.data;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success || !isReactionId(parsed.data.reactionId)) {
    return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
  }
  const reactionId = parsed.data.reactionId;

  const game = await loadGameWithTimeouts(id);
  if (!game) return NextResponse.json({ error: "Table not found." }, { status: 404 });
  await settleTournamentIfDecided(game, ownerToken);
  const seat = game.seats.find((candidate) => candidate.ownerToken === ownerToken);
  if (!seat) return NextResponse.json({ error: "You are not seated at this table." }, { status: 403 });

  const seatLimit = await checkRateLimit(`reaction:${id}:${seat.id}`, 1, REACTION_COOLDOWN_MS);
  if (!seatLimit.ok) return rateLimited(seatLimit.retryAfterSeconds);

  const client = adminClient();
  if (client) {
    const reaction = { seatId: seat.id, reactionId, sentAt: Date.now() };
    // Twice while the private channels roll out: see listenForSignals. A client keeps one channel per name, so each
    // send has its own.
    await Promise.all([true, false].map(async (isPrivate) => {
      const sender = new RealtimeChannel(`realtime:${reactionChannelName(id)}`, { config: { private: isPrivate } }, client.realtime);
      try {
        await sender.httpSend(PLAYER_REACTION, reaction);
      } catch (error) {
        console.error("Could not broadcast table reaction", { isPrivate, error });
      }
    }));
  }

  return NextResponse.json({ ok: true });
}
