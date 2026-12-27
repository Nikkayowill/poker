import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

interface Bucket {
  count: number;
  resetAt: number;
}

declare global {
  var __riverRoomRateLimits: Map<string, Bucket> | undefined;
}

const buckets = globalThis.__riverRoomRateLimits ?? new Map<string, Bucket>();
globalThis.__riverRoomRateLimits = buckets;

function sweep(now: number) {
  if (Math.random() > 0.02) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

function checkRateLimitInMemory(
  key: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const now = Date.now();
  sweep(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (bucket.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { ok: true };
}

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = UPSTASH_URL && UPSTASH_TOKEN
  ? new Redis({ url: UPSTASH_URL, token: UPSTASH_TOKEN })
  : null;

const redisLimiters = new Map<string, Ratelimit>();
function redisLimiterFor(limit: number, windowMs: number): Ratelimit {
  const cacheKey = `${limit}:${windowMs}`;
  let limiter = redisLimiters.get(cacheKey);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: redis!,
      limiter: Ratelimit.slidingWindow(limit, `${windowMs} ms`),
      prefix: "ratelimit",
    });
    redisLimiters.set(cacheKey, limiter);
  }
  return limiter;
}

async function checkRateLimitRedis(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }> {
  const { success, reset } = await redisLimiterFor(limit, windowMs).limit(key);
  if (success) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((reset - Date.now()) / 1000)) };
}

const limitsLifted = process.env.NODE_ENV !== "production"
  && process.env.RIVER_DISABLE_RATE_LIMITS === "1";

/**
 * Keyed by IP, never by cookie: a caller could mint a new cookie per request. Per instance unless
 * UPSTASH_REDIS_REST_URL/TOKEN are set.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }> {
  if (limitsLifted) return { ok: true };
  if (redis) return checkRateLimitRedis(key, limit, windowMs);
  return checkRateLimitInMemory(key, limit, windowMs);
}

export function getClientIp(request: NextRequest): string {
  // Vercel's own header first: a proxy in front could supply the generic one.
  const forwarded = request.headers.get("x-vercel-forwarded-for")
    ?? request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

export function callerKey(request: NextRequest): string {
  return `ip:${getClientIp(request)}`;
}

export function rateLimited(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: "Too many requests. Please slow down and try again shortly." },
    {
      status: 429,
      headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}

/** Convenience guard: returns a 429 response to return early, or null to proceed. */
export async function enforceRateLimit(
  request: NextRequest,
  route: string,
  limit: number,
  windowMs: number,
): Promise<NextResponse | null> {
  const result = await checkRateLimit(`${route}:${callerKey(request)}`, limit, windowMs);
  return result.ok ? null : rateLimited(result.retryAfterSeconds);
}
