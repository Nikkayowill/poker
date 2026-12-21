import type { ReactNode } from "react";
import clsx from "clsx";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { StackAcresLake } from "./stackacres-lake";

/** Shared by the route fallback and the world boot. Neither exposes a byte count. */
export function StackAcresLoading({
  fullscreen = false,
  hiding = false,
  children,
}: {
  fullscreen?: boolean;
  hiding?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={clsx("sa-loading", { "sa-loading-full": fullscreen, "sa-loading-hiding": hiding })}>
      <StackAcresLake paused={Boolean(children)} />
      <StackAcresLogo variant="wordmark" className="sa-play-logo" />
      {children ? (
        <div className="sa-loading-error" role="alert">{children}</div>
      ) : (
        <div className="sa-loading-status" role="status">
          Loading<span aria-hidden="true">...</span>
          <span className="sa-loading-track" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
