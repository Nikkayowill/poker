"use client";

import { Capacitor } from "@capacitor/core";
import Link from "next/link";
import { useEffect, useState } from "react";

import { formatStackAcresPrice, type StackAcresOffer } from "./stackacres-offer";
import { SwipeToPay } from "./swipe-to-pay";

/**
 * The buy control on the locked StackAcres page, then Stripe Checkout. Phones
 * get a slide-to-pay track and everything else a plain button. Buying is the
 * agreement to the Terms, and the line under the control says so.
 *
 * Also settles the return trip (?payment=success&session_id=...) so a player
 * lands in the farm even if the webhook is a beat behind.
 *
 * The native shell never sells it. The stores take a cut of, and have rules
 * about, in-app sales, so the app only points at the website.
 */
export function StackAcresBuy({ offer, registered }: { offer: StackAcresOffer; registered: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [native, setNative] = useState(false);

  useEffect(() => {
    // Capacitor and the URL are only known after mount.
    const timer = window.setTimeout(() => {
      setNative(Capacitor.isNativePlatform());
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

  if (native) {
    return <p>StackAcres is bought on the website at stackchips.app.</p>;
  }

  const price = formatStackAcresPrice(offer);

  if (!registered) {
    return (
      <p>
        Create a free account first so your purchase stays yours. <Link href="/">Back to the lobby</Link>
      </p>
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
        // The line under the control is the acceptance: it names the Terms and Privacy Policy.
        await fetch("/api/legal/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documents: pending }),
        });
        response = await purchase();
      }
      const data = (await response.json()) as { url?: string; error?: string; owned?: boolean };
      // Already theirs (bought before, or another tab finished first): go straight in.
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
        <Link href="/legal/privacy">Privacy Policy</Link>. Changed your mind? You can ask for a full refund within
        14 days if you have played under 2 hours. See the <Link href="/legal/stackacres-refunds">refund policy</Link>.
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function purchase(): Promise<Response> {
  return fetch("/api/stripe/stackacres", { method: "POST" });
}
