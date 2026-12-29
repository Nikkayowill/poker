import "server-only";
import { after } from "next/server";

/**
 * Runs `task` once the response is sent, so the player never waits for it. A plain un-awaited promise is not enough:
 * Vercel can freeze the function as soon as it has answered. Outside a request, as in a unit test, it runs at once.
 */
export function afterResponse(name: string, task: () => Promise<unknown>): void {
  const run = async () => {
    try {
      await task();
    } catch (error) {
      console.error("after_response.failed", { name, error });
    }
  };
  try {
    after(run);
  } catch {
    void run();
  }
}
