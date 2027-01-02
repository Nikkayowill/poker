"use client";

import { useSyncExternalStore } from "react";
import { BrowserOnly } from "@/components/shell/browser-only";
import { browserPreferenceStorage, writeStoredPreference } from "@/lib/profile/stored-preference";
import { STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";

const DISMISSED = "stackacres.cookieNoticeDismissed";
// The title stays mounted behind the portrait prompt. Dismiss both, even if storage is blocked.
let dismissedThisVisit = false;

function subscribe(refresh: () => void) {
  window.addEventListener(DISMISSED, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(DISMISSED, refresh);
    window.removeEventListener("storage", refresh);
  };
}

function isDismissed() {
  return dismissedThisVisit || browserPreferenceStorage()?.getItem(DISMISSED) === "1";
}

function dismiss() {
  dismissedThisVisit = true;
  writeStoredPreference(browserPreferenceStorage(), DISMISSED, "1");
  window.dispatchEvent(new Event(DISMISSED));
}

export function StackAcresCookieNotice({ farmSite }: { farmSite: boolean }) {
  const dismissed = useSyncExternalStore(subscribe, isDismissed, () => true);
  if (dismissed) return null;

  return (
    <BrowserOnly>
      <p className="sa-cookie-notice">
        <span>
          Essential cookies keep you signed in. This browser also stores game settings and farm data.{" "}
          <a href={farmSite ? `${STACKCHIPS_ORIGIN}/legal/privacy` : "/legal/privacy"}>Privacy policy</a>
        </span>
        <button type="button" className="sa-cta" onClick={dismiss}>Got it</button>
      </p>
    </BrowserOnly>
  );
}
