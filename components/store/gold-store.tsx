"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Coins } from "lucide-react";
import { useAppShell } from "@/components/shell/app-shell";
import { selectSound } from "@/lib/audio/ui-sounds";
import { legalDocumentPath } from "@/lib/legal/documents";
import { formatPrice, LegalGate, useCheckout } from "./checkout";

interface GoldTier {
  key: string;
  description: string;
  goldAmount: number;
  unitAmount: number;
  currency: string;
}

export function GoldStore({ gameId }: { gameId?: string }) {
  const [tiers, setTiers] = useState<GoldTier[]>([]);
  // The shared profile, so a purchase shows up in the header too.
  const { profile, setProfile } = useAppShell();
  const { gate, loading, pendingKey, error, notice, checkout } = useCheckout({
    gameId,
    loadError: "Could not load the Gold store.",
    load: useCallback(async () => {
      const [tiersResponse, profileResponse] = await Promise.all([
        fetch("/api/stripe/gold-tiers", { cache: "no-store" }),
        fetch("/api/profile", { cache: "no-store" }),
      ]);
      // Set the profile before the tiers can throw, or a Stripe failure shows a funded player "0 Gold".
      const profileData = await profileResponse.json().catch(() => null);
      if (profileResponse.ok && profileData?.profile) setProfile(profileData.profile);

      const tiersData = await tiersResponse.json();
      if (!tiersResponse.ok) throw new Error(tiersData.error ?? "Could not load the Gold store.");
      setTiers(tiersData.tiers);
      return tiersData.pendingDocuments;
    }, [setProfile]),
    onVerified: useCallback((payment) => {
      if (payment.profile) setProfile(payment.profile);
      return payment.paid ? "Payment received — your Gold is ready." : "Payment is still processing.";
    }, [setProfile]),
  });

  const balance = profile?.goldBalance ?? 0;
  const unlimited = profile?.unlimitedGold ?? false;
  const backHref = gameId ? `/?table=${gameId}` : "/";

  return (
    <main className="support-panel-shell">
      <header className="support-panel-header">
        <div>
          <h1>Buy Gold</h1>
          <p>Entertainment currency only. Gold has no cash value and cannot be redeemed or exchanged for real money.</p>
        </div>
        <div className="gold-store-header-actions">
          <span className="gold-store-balance">
            <Coins size={15} />
            {/* A null profile means "not known yet", never zero. */}
            <strong>{unlimited ? "Unlimited" : profile ? balance.toLocaleString() : "—"}</strong>
          </span>
          <Link className="support-panel-back" href={backHref}>← Back</Link>
        </div>
      </header>

      {error && <p className="support-panel-error">{error}</p>}
      {notice && <p className="support-panel-notice">{notice}</p>}

      {!loading && gate.documents.length > 0 && (
        <LegalGate
          heading="Before you buy"
          action="Continue to Gold packs"
          {...gate}
        />
      )}

      {!loading && gate.documents.length === 0 && (
        <div className="support-panel-tiers">
          {tiers.map((tier) => (
            <div className="support-panel-tier" key={tier.key}>
              <h3>{tier.goldAmount.toLocaleString()} Gold</h3>
              <p>{tier.description}</p>
              <div className="support-panel-tier-buttons">
                <button
                  type="button"
                  className="support-panel-tier-buy"
                  disabled={pendingKey !== null}
                  onClick={() => { selectSound(); void checkout(tier.key, { tierKey: tier.key }); }}
                >
                  {pendingKey === tier.key ? "Redirecting…" : formatPrice(tier.unitAmount, tier.currency)}
                </button>
              </div>
            </div>
          ))}
          {tiers.length === 0 && (
            <p className="support-panel-empty">Gold packs are not available right now.</p>
          )}
        </div>
      )}

      <footer className="support-panel-footer">
        Gold purchases aren&apos;t currently available to Washington State residents.{" "}
        <Link href={legalDocumentPath("gold_disclosure")}>Read the full disclosure</Link>
      </footer>
    </main>
  );
}
