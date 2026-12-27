"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { LEGAL_DOCUMENTS, legalDocumentPath } from "@/lib/legal/documents";
import type { ResolvedSupportTier } from "@/lib/server/stripe";
import type { StoredStripeSubscription } from "@/lib/server/stripe-store";
import { selectSound } from "@/lib/audio/ui-sounds";
import { formatPrice, LegalGate, useCheckout } from "./checkout";

export function SupportPanel({ gameId }: { gameId?: string }) {
  const [options, setOptions] = useState<ResolvedSupportTier[]>([]);
  const [membership, setMembership] = useState<StoredStripeSubscription | null>(null);
  const [portalPending, setPortalPending] = useState(false);
  const { gate, loading, pendingKey, error, setError, notice, checkout } = useCheckout({
    gameId,
    loadError: "Could not load support options.",
    load: useCallback(async () => {
      const response = await fetch("/api/stripe/tiers", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load support options.");
      setOptions(data.options);
      setMembership(data.membership ?? null);
      return data.pendingDocuments;
    }, []),
    onVerified: useCallback((payment) => {
      if (payment.membership) setMembership(payment.membership);
      return payment.paid ? "Thank you for supporting StackChips." : "Your payment is still processing.";
    }, []),
  });

  const manageMembership = async () => {
    if (portalPending) return;
    setPortalPending(true);
    setError(null);
    try {
      const response = await fetch("/api/stripe/portal-session", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not open the membership portal.");
      window.location.assign(data.url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the membership portal.");
      setPortalPending(false);
    }
  };

  const backHref = gameId ? `/?table=${gameId}` : "/";
  const disclosure = LEGAL_DOCUMENTS.support_disclosure;
  const activeMembership = membership && membership.status !== "canceled" ? membership : null;
  const membershipTier = activeMembership ? options.find((tier) => tier.key === activeMembership.tierKey) : undefined;

  return (
    <main className="support-panel-shell">
      <header className="support-panel-header">
        <div>
          <h1>Support StackChips</h1>
          <p>{disclosure.body[0]}</p>
        </div>
        <Link className="support-panel-back" href={backHref}>← Back</Link>
      </header>

      {error && <p className="support-panel-error">{error}</p>}
      {notice && <p className="support-panel-notice">{notice}</p>}

      {!loading && gate.documents.length > 0 && (
        <LegalGate
          heading="Before you continue"
          action="Continue"
          {...gate}
        />
      )}

      {!loading && gate.documents.length === 0 && (
        <>
          {activeMembership && (
            <div className="support-panel-membership">
              <div className={`support-panel-membership-body${activeMembership.status === "past_due" ? " is-past-due" : ""}`}>
                <strong>{membershipTier?.label ?? activeMembership.tierKey} member</strong>
                <span>
                  {activeMembership.status === "past_due"
                    ? "Payment failed — update your card to keep your membership."
                    : activeMembership.cancelAtPeriodEnd && activeMembership.currentPeriodEnd
                      ? `Ends ${new Date(activeMembership.currentPeriodEnd).toLocaleDateString()}`
                      : activeMembership.currentPeriodEnd
                        ? `Renews ${new Date(activeMembership.currentPeriodEnd).toLocaleDateString()}`
                        : "Active"}
                </span>
              </div>
              <button
                type="button"
                className="support-panel-membership-manage"
                disabled={portalPending}
                onClick={() => { selectSound(); void manageMembership(); }}
              >
                {portalPending ? "Opening…" : "Manage membership"}
              </button>
            </div>
          )}

          <div className="support-panel-tiers">
            {options.map((tier) => (
              <div className="support-panel-tier" key={tier.key}>
                <h3>{tier.label}</h3>
                <p>{tier.description}</p>
                <div className="support-panel-tier-buttons">
                  <button
                    type="button"
                    className="support-panel-tier-buy"
                    disabled={pendingKey !== null || !tier.oneTime}
                    onClick={() => { selectSound(); void checkout(`${tier.key}:one_time`, { tierKey: tier.key, billing: "one_time" }); }}
                  >
                    {pendingKey === `${tier.key}:one_time`
                      ? "Redirecting…"
                      : tier.oneTime
                        ? `One-time · ${formatPrice(tier.oneTime.unitAmount, tier.oneTime.currency)}`
                        : "One-time unavailable"}
                  </button>
                  <button
                    type="button"
                    className="support-panel-tier-monthly"
                    disabled={pendingKey !== null || !tier.monthly}
                    onClick={() => { selectSound(); void checkout(`${tier.key}:monthly`, { tierKey: tier.key, billing: "monthly" }); }}
                  >
                    {pendingKey === `${tier.key}:monthly`
                      ? "Redirecting…"
                      : tier.monthly
                        ? `Monthly · ${formatPrice(tier.monthly.unitAmount, tier.monthly.currency)}/mo`
                        : "Monthly unavailable"}
                  </button>
                </div>
              </div>
            ))}
            {options.length === 0 && (
              <p className="support-panel-empty">Support options are not available right now.</p>
            )}
          </div>

          <footer className="support-panel-footer">
            <HeartHandshake size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            {disclosure.body[1]}{" "}
            <Link href={legalDocumentPath("support_disclosure")}>Read the full disclosure</Link>
          </footer>
        </>
      )}
    </main>
  );
}
