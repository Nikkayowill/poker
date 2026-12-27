"use client";

import { useEffect, useState } from "react";
import { Download, EllipsisVertical, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { useInstallOffer } from "@/components/pwa/use-install-offer";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";

const DISMISS_STORAGE_KEY = "river.installPromptDismissedAt";
const DISMISS_COOLDOWN_MS = 2 * 24 * 60 * 60 * 1000;

export function InstallPrompt() {
  const { platform, installed, canPrompt, promptInstall } = useInstallOffer();
  const [withinCooldown, setWithinCooldown] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const dismissedAt = Number(window.localStorage.getItem(DISMISS_STORAGE_KEY) ?? 0);
      setWithinCooldown(Boolean(dismissedAt) && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const dismiss = () => {
    window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    setWithinCooldown(true);
  };

  const install = async () => {
    const outcome = await promptInstall();
    if (outcome === "dismissed") dismiss();
  };

  if (installed || withinCooldown || platform === null) return null;
  if (platform === "other" && !canPrompt) return null;

  return (
    <section className="install-banner" aria-label="Add StackChips to your home screen">
      <span className="install-banner-icon" aria-hidden="true">
        <Smartphone size={26} />
      </span>
      <div className="install-banner-body">
        <h2 className="install-banner-title">Add StackChips to your home screen</h2>
        <p className="install-banner-copy">
          Play it like a real app. Full screen, no browser bars, one tap to open.
        </p>
        {canPrompt ? (
          <button
            type="button"
            className="install-banner-action"
            onClick={() => { selectSound(); void install(); }}
          >
            <Download size={16} aria-hidden="true" /> Install App
          </button>
        ) : (
          <ol className="install-banner-steps">
            {platform === "ios" ? (
              <>
                <li><Share size={15} aria-hidden="true" /> Tap <b>Share</b> in Safari</li>
                <li><PlusSquare size={15} aria-hidden="true" /> Choose <b>Add to Home Screen</b></li>
              </>
            ) : (
              <>
                <li><EllipsisVertical size={15} aria-hidden="true" /> Open the browser <b>menu</b></li>
                <li><PlusSquare size={15} aria-hidden="true" /> Choose <b>Add to Home screen</b></li>
              </>
            )}
          </ol>
        )}
      </div>
      <button
        type="button"
        className="install-banner-dismiss"
        aria-label="Hide for now"
        onClick={() => { tapSound(); dismiss(); }}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
