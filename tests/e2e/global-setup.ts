import type { FullConfig } from "@playwright/test";

const EXPECTED_PERSISTENCE = "memory";
const TIMEOUT_MS = 60_000;
const POLL_MS = 250;

async function readHealth(baseURL: string): Promise<{ persistence?: string } | null> {
  try {
    const response = await fetch(new URL("/api/health", baseURL), {
      headers: { "Cache-Control": "no-store" },
    });
    return (await response.json()) as { persistence?: string };
  } catch {
    return null;
  }
}

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use?.baseURL;
  if (!baseURL) throw new Error("No baseURL is configured; cannot verify the target database.");

  const deadline = Date.now() + TIMEOUT_MS;
  let health = await readHealth(baseURL);
  while (!health && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    health = await readHealth(baseURL);
  }

  if (!health) {
    throw new Error(
      `Could not reach ${baseURL}/api/health within ${TIMEOUT_MS / 1000}s, so the target `
      + "database could not be verified. Refusing to run a suite that deletes profiles.",
    );
  }

  if (health.persistence !== EXPECTED_PERSISTENCE) {
    throw new Error(
      [
        "",
        "  REFUSING TO RUN — wrong database.",
        "",
        `  Expected persistence "${EXPECTED_PERSISTENCE}", server at ${baseURL} reports "${health.persistence}".`,
        "",
        "  This suite bulk-deletes profiles and creates tables. Against a real",
        "  Supabase project it would destroy live data and still report green.",
        "",
        "  Most likely cause: it is talking to a `npm run dev` server started",
        "  separately, which loads .env.local and its service-role key. Stop that",
        "  server and let Playwright start its own.",
        "",
      ].join("\n"),
    );
  }
}
