"use client";

import { useState } from "react";
import Link from "next/link";
import { useFarmSite } from "@/components/shell/use-farm-site";
import { STACKACRES_SITE_SIGN_IN } from "@/lib/stackacres/site";

export function RestoreFarm({ registered }: { registered: boolean }) {
  const farmSite = useFarmSite();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function restore() {
    setBusy(true);
    try {
      const response = await fetch("/api/account/restore-farm", { method: "POST" });
      if (response.status === 401) return setMessage("Sign in again to check your farm.");
      if (!response.ok) throw new Error();
      if ((await response.json()).restored) window.location.reload();
      else setMessage("No active farm found. Check that you used the original account.");
    } catch {
      setMessage("Couldn’t check farm access. Try again later.");
    } finally {
      setBusy(false);
    }
  }
  if (!registered) {
    const signIn = farmSite ? <a href={STACKACRES_SITE_SIGN_IN}>Sign in</a> : <Link href="/">Sign in</Link>;
    return <p>{signIn} with the account that has your farm.</p>;
  }
  return (
    <div className="sa-gate-buy">
      <button type="button" className="sa-cta sa-pay-button" disabled={busy} onClick={restore}>
        {busy ? "Checking…" : "Restore farm access"}
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
