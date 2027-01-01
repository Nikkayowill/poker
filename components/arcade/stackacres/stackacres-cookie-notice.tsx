"use client";

import { useState } from "react";
import { useBrowserPlatform } from "@/components/shell/browser-only";
import { STACKACRES_COOKIE_NOTICE, STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";

const NOTICE_MAX_AGE = 180 * 24 * 60 * 60;

export function StackAcresCookieNotice({ acknowledged, farmSite }: { acknowledged: boolean; farmSite: boolean }) {
  const platform = useBrowserPlatform();
  const [dismissed, setDismissed] = useState(false);

  if (platform !== "web" || acknowledged || dismissed) return null;

  const acknowledge = () => {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${STACKACRES_COOKIE_NOTICE}=1; Max-Age=${NOTICE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
    setDismissed(true);
  };

  return (
    <section className="sa-cookie-notice" aria-labelledby="sa-cookie-title">
      <div className="sa-cookie-copy">
        <h2 id="sa-cookie-title">Cookies on StackAcres</h2>
        <p>Essential cookies keep you signed in and protect your session. This browser also remembers your cookie choice.</p>
      </div>
      <div className="sa-cookie-actions">
        <a href={farmSite ? `${STACKCHIPS_ORIGIN}/legal/privacy` : "/legal/privacy"}>Privacy policy</a>
        <button type="button" onClick={acknowledge}>Continue with essential cookies</button>
      </div>
    </section>
  );
}
