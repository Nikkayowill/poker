import { NextResponse } from "next/server";
import { z } from "zod";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import { isDuelGameId } from "@/lib/pvp/registry";
import {
  listDuelChallenges,
  openDuelChallenge,
  readDuelMatch,
  toDuelErrorResponse,
} from "@/lib/server/pvp-match-service";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { refuse, sessionRoute } from "@/lib/server/session-route";

export const runtime = "nodejs";

const openSchema = z.object({
  stake: z.number().int().min(MIN_DUEL_STAKE),
  /** Null/absent is an open challenge, which anyone may take. */
  opponentId: z.string().uuid().nullish(),
});

function resolveGame(game: string): string | null {
  return isDuelGameId(game) ? game : null;
}

export const GET = sessionRoute<{ params: Promise<{ game: string }> }>(
  "pvp:read",
  120,
  toDuelErrorResponse,
  async (request, token, context) => {
    const game = resolveGame((await context.params).game);
    if (!game) return refuse("That game is not available.", 404);

    const [match, challenges] = await Promise.all([
      readDuelMatch(token, game),
      listDuelChallenges(token, game),
    ]);
    return NextResponse.json({
      match: match.match,
      challenges: challenges.challenges,
      profile: match.profile,
    });
  },
);

// Every accepted call here escrows Gold, so this is tight: a scripted loop
// would lock a wallet up in offers rather than just making noise.
export const POST = sessionRoute<{ params: Promise<{ game: string }> }>(
  "pvp:challenge",
  30,
  toDuelErrorResponse,
  async (request, token, context) => {
    const game = resolveGame((await context.params).game);
    if (!game) return refuse("That game is not available.", 404);

    const parsed = openSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse(`Wager at least ${MIN_DUEL_STAKE.toLocaleString()} Gold to challenge at.`, 400);
    }
    const refused = await refuseStakedEntry(token);
    if (refused) return refused;

    const result = await openDuelChallenge(
      token,
      game,
      parsed.data.stake,
      parsed.data.opponentId ?? null,
    );
    return NextResponse.json(result);
  },
);
