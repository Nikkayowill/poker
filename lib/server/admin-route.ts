import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { passkeyRequired } from "./admin-accounts";
import { consumeConfirmation } from "./admin-second-step";
import { adminIdentity, isAdminAuthorized } from "./admin-auth";
import { publicErrorMessage } from "./public-error";
import { enforceRateLimit } from "./rate-limit";

interface AdminRoute {
  bucket: string;
  /** Default to owner. All other access is opt-in at the handler. */
  access?: "admin" | "moderator";
  confirm?: true;
  perMinute: number;
  /** Shown when the handler throws something that is not safe to show. */
  failure: string;
}

/** Rate limited first, then admin session only. Anyone else gets a 404. */
export function adminRoute(
  { bucket, perMinute, failure, access, confirm }: AdminRoute,
  handle: (request: NextRequest) => Promise<NextResponse>,
) {
  return async (request: NextRequest) => {
    const limited = await enforceRateLimit(request, bucket, perMinute, 60 * 1000);
    if (limited) return limited;
    try {
      if (!await isAdminAuthorized(request)) {
        return NextResponse.json({ error: "Not found." }, { status: 404 });
      }
      const role = adminIdentity(request)?.role;
      if (!role || (role !== "owner" && access !== "moderator" && !(access === "admin" && role === "admin"))) {
        return NextResponse.json({ error: "Insufficient permissions." }, { status: 403 });
      }
      if (confirm && passkeyRequired() && !await consumeConfirmation(request)) {
        return NextResponse.json({ error: "Verify this action with your passkey." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Admin verification unavailable." }, { status: 503 });
    }
    try {
      return await handle(request);
    } catch (error) {
      return NextResponse.json({ error: publicErrorMessage(error, failure) }, { status: 400 });
    }
  };
}

export function adminPost<Schema extends z.ZodType>(
  { schema, invalid, ...route }: AdminRoute & { schema: Schema; invalid: string },
  handle: (body: z.infer<Schema>, request: NextRequest) => Promise<NextResponse>,
) {
  return adminRoute(route, async (request) => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: invalid }, { status: 400 });
    return handle(parsed.data, request);
  });
}
