type ActionAttempt<T> = { response: Response; data: T; attempts: number };

type ActionRetryOptions = {
  delaysMs?: readonly number[];
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Record a pending save even if a later attempt is throttled or loses its reply. */
  onStillSaving?: () => void;
};

const DEFAULT_DELAYS_MS = [400, 1200] as const;
const DEFAULT_TIMEOUT_MS = 12_000;
const GATEWAY_STATUSES = new Set([502, 503, 504]);

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Every attempt carries the same intent key (the caller builds `send` around it), so a write that already landed
 * is replayed by the server rather than run twice.
 */
export async function sendActionWithRetry<T>(
  send: (attempt: number, signal: AbortSignal) => Promise<Response>,
  options: ActionRetryOptions = {},
): Promise<ActionAttempt<T>> {
  const delays = options.delaysMs ?? DEFAULT_DELAYS_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const sleep = options.sleep ?? wait;

  for (let attempt = 1; ; attempt += 1) {
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      const response = await send(attempt, signal);
      if (GATEWAY_STATUSES.has(response.status)) throw new Error(`gateway ${response.status}`);
      if (response.status === 429 || response.status === 401) {
        return { response, data: undefined as T, attempts: attempt };
      }
      const data = (await response.json()) as T;
      // The first request is still running on the server. Ask again while there are tries left.
      const later = delays[attempt - 1];
      if (response.ok && (data as { stillSaving?: boolean } | null)?.stillSaving) {
        options.onStillSaving?.();
        if (later !== undefined) {
          await sleep(later);
          continue;
        }
      }
      return { response, data, attempts: attempt };
    } catch (error) {
      const delay = delays[attempt - 1];
      if (delay === undefined) throw error;
      await sleep(delay);
    }
  }
}
