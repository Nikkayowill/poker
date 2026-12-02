"use client";

import { useEffect, useState } from "react";
import { Download, EllipsisVertical, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { useInstallOffer } from "@/components/pwa/use-install-offer";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";

const DISMISS_STORAGE_KEY = "river.installPromptDismissedAt";
// Short on purpose: this is the app's main ask, so a reflex tap on the X
// should not hide it for weeks.
const DISMISS_COOLDOWN_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * The "add to home screen" banner at the top of the main menu.
 *
 * Platform detection and the captured `beforeinstallprompt` come from
 * useInstallOffer, shared with the sign-in page's one-line footnote.
 *
 * It shows for anyone playing in a browser tab. iPhone and Android get the
 * real steps even when the browser has no install button to offer, because
 * the menu is the one place a player will read them. Desktop only sees it
 * when Chromium offers a one-click install.
 */
export function InstallPrompt() {
  const { platform, installed, canPrompt, promptInstall } = useInstallOffer();
  // Starts hidden and only reveals once the dismissal cooldown has actually
  // been checked, so a returning visitor never sees a one-frame flash of a
  // banner they already dismissed.
  const [withinCooldown, setWithinCooldown] = useState(true);

  useEffect(() => {
    // Deferred a tick for the same reason useInstallOffer defers its own
    // reads, see the note there.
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
