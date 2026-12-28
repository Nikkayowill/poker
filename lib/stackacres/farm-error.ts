/**
 * What the farm says when its page breaks (app/(lobby)/games/stackacres/error.tsx). Two cases read differently to a
 * player: the game was updated under an open page, which a reload fixes, and a real fault.
 */

export type FarmErrorKind = "update" | "crash";

/** A page left open across a release asks for script files that are no longer there. Browsers word it three ways. */
const STALE_PAGE = /ChunkLoadError|Loading chunk|Failed to load chunk|dynamically imported module|Importing a module script failed/i;

export function farmErrorKind(error: unknown): FarmErrorKind {
  if (!error || typeof error !== "object") return "crash";
  const { name, message } = error as { name?: unknown; message?: unknown };
  return STALE_PAGE.test(`${typeof name === "string" ? name : ""} ${typeof message === "string" ? message : ""}`) ? "update" : "crash";
}

export const FARM_ERROR_COPY: Readonly<Record<FarmErrorKind, { readonly line: string; readonly saved: string }>> = {
  update: {
    line: "StackAcres was updated while this page was open.",
    saved: "Reload to get the new version. Your farm is saved.",
  },
  crash: {
    line: "Something went wrong and the farm had to stop.",
    saved: "Your farm is saved as you play, so only the last moment could be missing.",
  },
};
