import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isBanned } from "./profile-store";
import { enforceRateLimit } from "./rate-limit";
import { readSessionToken } from "./session";
import { refuse, sessionRoute, SUSPENDED } from "./session-route";

type ErrorMapper = (error: unknown) => NextResponse;

export const puzzleDaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const startSchema = z.object({ wager: z.number().int().min(0).optional(), day: puzzleDaySchema.optional() });

export function dailyLobbyRoutes(options: {
  key: string;
  read(token: string, day?: string): Promise<unknown>;
  start(token: string, wager: number, day?: string): Promise<unknown>;
  toErrorResponse: ErrorMapper;
}) {
  return {
    GET: sessionRoute(`${options.key}:read`, 120, options.toErrorResponse, async (request, token) => {
      const day = request.nextUrl.searchParams.get("day");
      if (day && !puzzleDaySchema.safeParse(day).success) return refuse("That is not a puzzle day.", 400);
      return NextResponse.json(await options.read(token, day ?? undefined));
    }),
    POST: sessionRoute(`${options.key}:start`, 60, options.toErrorResponse, async (request, token) => {
      if (await isBanned(token)) return refuse(SUSPENDED, 403);
      // null, not {}: an unreadable body must be refused, never opened as a free round that uses up the day.
      const parsed = startSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return refuse("That is not a wager.", 400);
      return NextResponse.json(await options.start(token, parsed.data.wager ?? 0, parsed.data.day));
    }),
  };
}

export function dailyGuessRoute<TGuess>(options: {
  key: string;
  guess: z.ZodType<TGuess>;
  badGuess: string;
  play(token: string, guess: TGuess): Promise<unknown>;
  toErrorResponse: ErrorMapper;
}) {
  return sessionRoute(`${options.key}:guess`, 120, options.toErrorResponse, async (request, token) => {
    const parsed = options.guess.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return refuse(options.badGuess, 400);
    if (await isBanned(token)) return refuse(SUSPENDED, 403);
    return NextResponse.json(await options.play(token, parsed.data));
  });
}

/** Never mints a session: a signed-out visitor browsing the archive must not create a profile. */
export function dailyArchiveRoute(key: string, list: (token: string | null) => Promise<unknown>, toErrorResponse: ErrorMapper) {
  return async function GET(request: NextRequest): Promise<NextResponse> {
    const limited = await enforceRateLimit(request, `${key}:archive`, 60, 60 * 1000);
    if (limited) return limited;
    try {
      return NextResponse.json(await list(readSessionToken(request)));
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}
