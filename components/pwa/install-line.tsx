"use client";

import { Download, Smartphone } from "lucide-react";
import { installShortStep } from "@/lib/pwa/platform";
import { useInstallOffer } from "@/components/pwa/use-install-offer";

export function InstallLine() {
  const { platform, installed, canPrompt, promptInstall } = useInstallOffer();

  // platform is null only for the first tick, before the UA has been read.
  // Rendering a guess and correcting it is a visible flicker.
  if (installed || platform === null) return null;

  return (
    <p className="entry-install">
      <Smartphone size={14} aria-hidden="true" />
      {canPrompt ? (
        <>
          <span>Install StackChips as an app.</span>
          <button type="button" className="entry-install-action" onClick={() => void promptInstall()}>
            <Download size={13} aria-hidden="true" /> Install
          </button>
        </>
      ) : (
        // No button, because there is no programmatic install to fire. A
        // button that does nothing is worse than the taps that work.
        <span>Install as an app: {installShortStep(platform)}.</span>
      )}
    </p>
  );
}
