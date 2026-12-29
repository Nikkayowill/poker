import "server-only";
import { NextResponse } from "next/server";
import { publicErrorMessage } from "./public-error";

export class ArcadeRequestError<TSnapshot, TReason extends string = never> extends Error {
  readonly status: number;
  readonly reason?: TReason;
  readonly round?: TSnapshot;

  constructor(
    message: string,
    status: number,
    options: { reason?: TReason; round?: TSnapshot } = {},
  ) {
    super(message);
    this.status = status;
    this.reason = options.reason;
    this.round = options.round;
  }
}

export function toArcadeErrorResponse(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof ArcadeRequestError) {
    return NextResponse.json(
      {
        error: error.message,
        ...(error.reason ? { reason: error.reason } : {}),
        ...(error.round ? { round: error.round } : {}),
      },
      { status: error.status },
    );
  }
  // The debit's own guard is the authority on balance; any check before it is a stale read.
  const message = publicErrorMessage(error, fallbackMessage);
  const status = message === "Not enough Gold." ? 400 : 500;
  return NextResponse.json({ error: message }, { status });
}
