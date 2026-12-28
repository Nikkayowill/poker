"use client";

import { useEffect } from "react";
import { StackAcresLoading } from "@/components/arcade/stackacres/stackacres-loading";
import { stackAcresDisplay, stackAcresPixel } from "@/components/arcade/stackacres/stackacres-font";
import { reportFatalError } from "@/lib/monitoring/monitor";
import { FARM_ERROR_COPY, farmErrorKind } from "@/lib/stackacres/farm-error";

/**
 * Shown when anything on the farm page throws. Without it the only catch was the app's bare white error page, with
 * no way back but the browser's own reload. A page left open across a release lands here too, because its script
 * files are gone, and that one is fixed by a reload, not by trying again.
 */
export default function StackAcresError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportFatalError(error);
  }, [error]);

  const kind = farmErrorKind(error);
  const copy = FARM_ERROR_COPY[kind];
  const reload = () => window.location.reload();

  return (
    <div className={`sa-theme ${stackAcresDisplay.variable} ${stackAcresPixel.variable}`}>
      <StackAcresLoading fullscreen>
        <p>{copy.line}</p>
        <p>{copy.saved}</p>
        {kind === "update" ? (
          <button type="button" className="sa-loading-action" onClick={reload}>Reload</button>
        ) : (
          <>
            <button type="button" className="sa-loading-action" onClick={() => retry()}>Open the farm again</button>
            <button type="button" className="sa-loading-action" onClick={reload}>Reload the page</button>
          </>
        )}
      </StackAcresLoading>
    </div>
  );
}
