import "server-only";

export interface TtlCache<T> {
  /** The cached value if it's still within `ttlMs` of when it was set, else null. */
  read(now?: number): T | null;
  write(value: T, now?: number): void;
  reset(): void;
}

export function createTtlCache<T>(ttlMs: number): TtlCache<T> {
  let cached: { at: number; value: T } | null = null;
  return {
    read(now = Date.now()) {
      if (!cached || now - cached.at >= ttlMs) return null;
      return cached.value;
    },
    write(value, now = Date.now()) {
      cached = { at: now, value };
    },
    reset() {
      cached = null;
    },
  };
}
