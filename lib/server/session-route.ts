import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "./rate-limit";
import { readOrCreateSessionToken, withRequestSessionCookie } from "./session";

/**
 * Rate limit, session token, error mapping and session cookie around one handler. `context` is what Next passes a
 * dynamic route, so `[id]` handlers name its type.
 */
export function sessionRoute<Context = unknown>(
  key: string,
  perMinute: number,
  toErrorResponse: (error: unknown) => NextResponse,
  handle: (request: NextRequest, token: string, context: Context) => Promise<NextResponse>,
) {
  return async function route(request: NextRequest, context?: Context): Promise<NextResponse> {
    const limited = await enforceRateLimit(request, key, perMinute, 60 * 1000);
    if (limited) return limited;

    const token = readOrCreateSessionToken(request);
    const response = await handle(request, token, context as Context).catch(toErrorResponse);
    return withRequestSessionCookie(request, response, token);
  };
}

export function refuse(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export const SUSPENDED = "Your account has been suspended.";
