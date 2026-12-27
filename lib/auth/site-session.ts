import { siblingOrigin } from "@/lib/stackacres/site";

const TIMEOUT_MS = 4_000;

/** "none" is a real answer: nobody is playing at the other address. "failed" means it could not be asked. */
export type AdoptResult = "adopted" | "none" | "failed";

/** Brings the player from the other address here, unless someone is already playing here. */
export async function adoptSiblingSession(own: string = window.location.origin): Promise<AdoptResult> {
  const sibling = siblingOrigin(own);
  if (!sibling) return "none";
  try {
    const asked = await fetch(`${sibling}/api/site-link`, {
      cache: "no-store",
      credentials: "include",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!asked.ok) return "failed";
    const { ticket } = (await asked.json()) as { ticket: string | null };
    if (!ticket) return "none";
    const claimed = await fetch("/api/site-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return claimed.ok ? "adopted" : "failed";
  } catch {
    return "failed";
  }
}

/** Best effort. The other address keeps a guest, because nothing else holds a guest's progress. */
export async function signOutSibling(own: string = window.location.origin): Promise<void> {
  const sibling = siblingOrigin(own);
  if (!sibling) return;
  await fetch(`${sibling}/api/site-link/signout`, {
    method: "POST",
    credentials: "include",
    keepalive: true,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {});
}
