"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useFarmSite } from "@/components/shell/use-farm-site";
import { STACKACRES_SITE_SIGN_IN } from "@/lib/stackacres/site";
import { formatStackAcresPrice, type StackAcresOffer } from "./stackacres-offer";
import { SwipeToPay } from "./swipe-to-pay";

/** Buys the farm through Stripe Checkout, and settles the return trip (?payment=success&session_id=...) in case the
 *  webhook is late. */
export function StackAcresBuy({ offer, registered }: { offer: StackAcresOffer; registered: boolean }) {
  const farmSite = useFarmSite();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get("session_id");
      if (params.get("payment") !== "success" || !sessionId) return;
      setBusy(true);
      void fetch(`/api/stripe/checkout-session/verify?session_id=${encodeURIComponent(sessionId)}`, { cache: "no-store" })
        .then(async (response) => {
          const data = (await response.json()) as { paid?: boolean; error?: string };
          if (!response.ok) throw new Error(data.error ?? "Could not verify the payment.");
          if (data.paid) {
            window.location.replace("/games/stackacres");
            return;
          }
          setError("Your payment is still processing. Refresh in a minute.");
          setBusy(false);
        })
        .catch((caught) => {
          setError(caught instanceof Error ? caught.message : "Could not verify the payment.");
          setBusy(false);
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const price = formatStackAcresPrice(offer);

  // Most visitors arrive without an account, so this is the door most of them use: a button, not a line of text.
  if (!registered) {
    const label = "Create a free account to buy";
    return (
      <div className="sa-gate-buy">
        {farmSite
          ? <a className="sa-cta sa-gate-account" href={STACKACRES_SITE_SIGN_IN}>{label}</a>
          : <Link className="sa-cta sa-gate-account" href="/">{label}</Link>}
        <p className="sa-gate-fine">
          Your purchase is kept on your account, so the game is yours on any phone or computer you sign in on.
          Already have an account? Sign in the same way. You can ask for a full refund within 14 days if you have
          played under 2 hours. See the <Link href="/legal/stackacres-refunds">refund policy</Link>.
        </p>
      </div>
    );
  }

  const buy = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      let response = await purchase();
      if (response.status === 412) {
        const pending = ((await response.json()) as { pendingAcceptances?: string[] }).pendingAcceptances ?? [];
        await fetch("/api/legal/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documents: pending }),
        });
        response = await purchase();
      }
      const data = (await response.json()) as { url?: string; error?: string; owned?: boolean };
      if (data.owned) {
        window.location.replace("/games/stackacres");
        return;
      }
      if (!response.ok || !data.url) throw new Error(data.error ?? "Could not start checkout.");
      window.location.assign(data.url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start checkout.");
      setBusy(false);
    }
  };

  return (
    <div className="sa-gate-buy">
      <button type="button" className="sa-cta sa-pay-button" disabled={busy} onClick={() => void buy()}>
        {busy ? "One moment..." : `Buy StackAcres for ${price}`}
      </button>
      <SwipeToPay label={`Swipe to pay ${price}`} busy={busy} onConfirm={() => void buy()} />
      <p className="sa-gate-fine">
        By buying you agree to the <Link href="/legal/terms">Terms</Link> and{" "}
        <Link href="/legal/privacy">Privacy Policy</Link>, as well as the{" "}
        <Link href="/legal/gold-disclosure">Gold</Link> and <Link href="/legal/support">support</Link> disclosures.
        This payment buys StackAcres only. Changed your mind? You can ask for a full refund within
        14 days if you have played under 2 hours. See the <Link href="/legal/stackacres-refunds">refund policy</Link>.
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function purchase(): Promise<Response> {
  return fetch("/api/stripe/stackacres", { method: "POST" });
}
