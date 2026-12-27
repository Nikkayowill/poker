import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isBanned } from "./profile-store";
import { refuse, sessionRoute, SUSPENDED } from "./session-route";

interface Service {
  read(token: string): Promise<unknown>;
  resign(token: string): Promise<unknown>;
  toErrorResponse(error: unknown): NextResponse;
}

export const wagerSchema = z.object({ wager: z.number().int().min(0) });
export const versionSchema = z.number().int().positive();
const resignSchema = z.object({ action: z.literal("resign") });

export function soloLobbyRoutes<TStart extends { wager: number }>(options: {
  key: string;
  service: Service;
  start: z.ZodType<TStart>;
  badStart: string;
  open(token: string, start: TStart): Promise<unknown>;
}) {
  const { key, service } = options;
  return {
    GET: sessionRoute(`${key}:read`, 120, service.toErrorResponse, async (_request, token) =>
      NextResponse.json(await service.read(token)),
    ),
    POST: sessionRoute(`${key}:start`, 30, service.toErrorResponse, async (request, token) => {
      const parsed = options.start.safeParse(await request.json().catch(() => ({})));
      if (!parsed.success) return refuse(options.badStart, 400);
      if (parsed.data.wager > 0 && (await isBanned(token))) return refuse(SUSPENDED, 403);
      return NextResponse.json(await options.open(token, parsed.data));
    }),
  };
}

export function soloActionRoute<TMove>(options: {
  key: string;
  service: Service;
  move: z.ZodType<TMove>;
  badMove: string;
  play(token: string, move: TMove): Promise<unknown>;
  perMinute?: number;
  /** Set where resigning pays out: a banned player may give up a wager but not collect one. */
  banBlocksResign?: boolean;
}) {
  const { key, service } = options;
  return sessionRoute(`${key}:act`, options.perMinute ?? 600, service.toErrorResponse, async (request, token) => {
    const body: unknown = await request.json().catch(() => ({}));
    const resigning = resignSchema.safeParse(body).success;
    if (resigning) {
      if (options.banBlocksResign && (await isBanned(token))) return refuse(SUSPENDED, 403);
      return NextResponse.json(await service.resign(token));
    }

    const parsed = options.move.safeParse(body);
    if (!parsed.success) return refuse(options.badMove, 400);
    if (await isBanned(token)) return refuse(SUSPENDED, 403);
    return NextResponse.json(await options.play(token, parsed.data));
  });
}
