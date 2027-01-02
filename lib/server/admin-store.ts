import "server-only";
import { Redis } from "@upstash/redis";

// Never fall back to process memory on a deployed instance. In particular a
// Redis outage cannot make a second instance think a passkey is unregistered.
let client: Redis | undefined;
function database() {
  if (process.env.NODE_ENV !== "production") return null;
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error("Admin storage is not configured.");
  }
  return client ??= Redis.fromEnv();
}

interface Entry { value: unknown; until: number }
declare global {
  var __stackchipsLocalAdmin: Map<string, Entry> | undefined;
}
const local = globalThis.__stackchipsLocalAdmin ??= new Map<string, Entry>();

function localEntry(key: string) {
  const found = local.get(key);
  if (found && found.until > Date.now()) return found;
  local.delete(key);
}

export async function putAdminRecord(key: string, value: unknown, seconds?: number, once = false) {
  const redis = database();
  if (redis) {
    const result = await redis.set(key, value, once ? (seconds ? { nx: true, ex: seconds } : { nx: true }) : seconds ? { ex: seconds } : {});
    return result === "OK";
  }
  if (once && localEntry(key)) return false;
  local.set(key, { value, until: seconds ? Date.now() + seconds * 1000 : Infinity });
  return true;
}

export async function readAdminRecord<T>(key: string, refreshSeconds?: number): Promise<T | null> {
  const redis = database();
  if (redis) {
    if (!refreshSeconds) return redis.get<T>(key);
    // EXPIRE cannot recreate a session removed concurrently by logout.
    const [value] = await redis.multi().get(key).expire(key, refreshSeconds).exec<[T | null, number]>();
    return value;
  }
  const entry = localEntry(key);
  if (!entry) return null;
  if (refreshSeconds) entry.until = Date.now() + refreshSeconds * 1000;
  return entry.value as T;
}

export async function takeAdminRecord<T>(key: string): Promise<T | null> {
  const redis = database();
  if (redis) return redis.getdel<T>(key);
  const entry = localEntry(key);
  local.delete(key);
  return entry ? entry.value as T : null;
}

// Some authenticators always report zero. For the others, two simultaneous
// assertions must never be able to move the stored counter backwards.
export async function advanceCounter(key: string, counter: number) {
  const redis = database();
  if (redis) {
    return await redis.eval(`
      local old = tonumber(redis.call('GET', KEYS[1]) or '0')
      if old >= tonumber(ARGV[1]) then return 0 end
      redis.call('SET', KEYS[1], ARGV[1])
      return 1`, [key], [counter]) === 1;
  }
  if (Number(localEntry(key)?.value ?? 0) >= counter) return false;
  local.set(key, { value: counter, until: Infinity });
  return true;
}
