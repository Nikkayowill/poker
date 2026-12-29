"use client";

import { useEffect } from "react";
import { ProblemPage } from "@/components/shell/problem-page";
import { reportFatalError } from "@/lib/monitoring/monitor";
import { farmErrorKind } from "@/lib/stackacres/farm-error";

/** Shown when a page throws. Gold and hands live on the server, so a reload always gets back to the real state. */
export function CrashPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportFatalError(error);
  }, [error]);

  // A page left open across a release asks for script files that are gone. Only a reload fixes that.
  const updated = farmErrorKind(error) === "update";
  const reload = () => window.location.reload();

  return (
    <ProblemPage
      kicker="StackChips"
      title={updated ? "There’s a new version." : "Something went wrong."}
      actions={
        <>
          <button type="button" className="floor-play" onClick={updated ? reload : retry}>
            {updated ? "Reload" : "Try again"}
          </button>
          {/* A full page load, not a Link: the crashed app may not be able to navigate. */}
          <button type="button" className="legal-page-back" onClick={() => window.location.assign("/")}>
            Go to the home page
          </button>
        </>
      }
    >
      {updated
        ? "StackChips was updated while this page was open. Reload to carry on."
        : "Your Gold is safe. If you were in a game, open it again to pick up where you left off."}
    </ProblemPage>
  );
}
