import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/brain-streak";
import type { BrainStreakService } from "./brain-streak-service";
import { isBanned } from "./profile-store";
import { enforceRateLimit } from "./rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "./session";

/**
 * The two route files every streak game (Quick Math, Trivia Blitz, Pattern
 * Predictor, Sequence Recall) shares. A game's route.ts and actions/route.ts
 * call these with its own service and re-export the handlers.
 *
 * `game` is the id used in the rate-limit keys, so it must stay the same
 * string the routes used before this file existed.
 */

const startSchema = z.object({ wager: z.number().int().min(0) });

/** The lobby route: GET reads the caller's run, POST opens one. */
export function createBrainStreakLobbyRoutes(game: string, service: BrainStreakService) {
  async function GET(request: NextRequest) {
    const limited = await enforceRateLimit(request, `${game}:read`, 120, 60 * 1000);
    if (limited) return limited;

    const token = readOrCreateSessionToken(request);
    try {
      return withRequestSessionCookie(request, NextResponse.json(await service.read(token)), token);
    } catch (error) {
      return withRequestSessionCookie(request, service.toErrorResponse(error), token);
    }
  }

  async function POST(request: NextRequest) {
    const limited = await enforceRateLimit(request, `${game}:start`, 30, 60 * 1000);
    if (limited) return limited;

    const token = readOrCreateSessionToken(request);
    try {
      const parsed = startSchema.safeParse(await request.json().catch(() => ({})));
      if (!parsed.success) {
        return withRequestSessionCookie(
          request,
          NextResponse.json({ error: `Wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.` }, { status: 400 }),
          token,
        );
      }
      if (parsed.data.wager > 0 && (await isBanned(token))) {
        return withRequestSessionCookie(
          request,
          NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
          token,
        );
      }

      const result = await service.open(token, parsed.data.wager);
      return withRequestSessionCookie(request, NextResponse.json(result), token);
    } catch (error) {
      return withRequestSessionCookie(request, service.toErrorResponse(error), token);
    }
  }

  return { GET, POST };
}

/**
 * The actions route: `answer` submits a guess, `resign` cashes out early.
 * `maxAnswerLength` is the cap on one answer string. Sequence Recall needs a
 * much bigger one because its answer grows by an entry every correct round.
 */
export function createBrainStreakActionRoute(game: string, service: BrainStreakService, maxAnswerLength = 200) {
  const answerSchema = z.object({
    action: z.literal("answer"),
    version: z.number().int().positive(),
    given: z.string().min(1).max(maxAnswerLength),
  });
  const resignSchema = z.object({ action: z.literal("resign") });
  const bodySchema = z.discriminatedUnion("action", [answerSchema, resignSchema]);

  async function POST(request: NextRequest) {
    const limited = await enforceRateLimit(request, `${game}:act`, 600, 60 * 1000);
    if (limited) return limited;

    const token = readOrCreateSessionToken(request);
    try {
      const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
      if (!parsed.success) {
        return withRequestSessionCookie(request, NextResponse.json({ error: "Send an answer." }, { status: 400 }), token);
      }

      // Cash out pays the ladder here, so it is gated the same as an answer.
      if (await isBanned(token)) {
        return withRequestSessionCookie(
          request,
          NextResponse.json({ error: "Your account has been suspended." }, { status: 403 }),
          token,
        );
      }

      const result = parsed.data.action === "resign"
        ? await service.resign(token)
        : await service.answer(token, { version: parsed.data.version, given: parsed.data.given });
      return withRequestSessionCookie(request, NextResponse.json(result), token);
    } catch (error) {
      return withRequestSessionCookie(request, service.toErrorResponse(error), token);
    }
  }

  return { POST };
}
