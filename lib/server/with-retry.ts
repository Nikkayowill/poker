import "server-only";

const ATTEMPTS = 3;
const FIRST_DELAY_MS = 150;

/** Runs `write` up to three times. Only for writes that are safe to repeat, such as a credit under a fixed ledger id. */
export async function withRetry<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await write();
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, FIRST_DELAY_MS * attempt));
    }
  }
}
