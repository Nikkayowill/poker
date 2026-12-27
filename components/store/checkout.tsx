"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { ShieldCheck } from "lucide-react";
import { selectSound } from "@/lib/audio/ui-sounds";
import type { LegalDocument } from "@/lib/legal/documents";
import type { PlayerProfile } from "@/lib/profile/types";
import type { StoredStripeSubscription } from "@/lib/server/stripe-store";

interface VerifiedPayment {
  paid: boolean;
  profile?: PlayerProfile;
  membership?: StoredStripeSubscription | null;
}

const messageOf = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

export function formatPrice(unitAmount: number, currency: string): string {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: currency.toUpperCase() }).format(unitAmount / 100);
}

/**
 * Legal acceptance, checkout and the return from Stripe. `load` fetches the page's data and returns the documents
 * still to accept. Both callbacks must be stable.
 */
export function useCheckout({
  gameId,
  load,
  loadError,
  onVerified,
}: {
  gameId?: string;
  load: () => Promise<LegalDocument[]>;
  loadError: string;
  /** Returns the notice to show. */
  onVerified: (payment: VerifiedPayment) => string;
}) {
  const [pendingDocuments, setPendingDocuments] = useState<LegalDocument[]>([]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setPendingDocuments(await load());
    } catch (caught) {
      setError(messageOf(caught, loadError));
    } finally {
      setLoading(false);
    }
  }, [load, loadError]);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (params.get("payment") !== "success" || !sessionId) return;
    const timer = window.setTimeout(() => {
      void fetch(`/api/stripe/checkout-session/verify?session_id=${encodeURIComponent(sessionId)}`, { cache: "no-store" })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Could not verify the payment.");
          setNotice(onVerified(data));
        })
        .catch((caught) => setError(messageOf(caught, "Could not verify the payment.")))
        .finally(() => {
          params.delete("payment");
          params.delete("session_id");
          const query = params.toString();
          window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [onVerified]);

  const acceptDocuments = async () => {
    setError(null);
    try {
      const response = await fetch("/api/legal/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documents: pendingDocuments.map((doc) => doc.slug) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not record your acceptance.");
      setPendingDocuments([]);
    } catch (caught) {
      setError(messageOf(caught, "Could not record your acceptance."));
    }
  };

  const checkout = async (key: string, order: { tierKey: string; billing?: string }) => {
    if (pendingKey) return;
    setPendingKey(key);
    setError(null);
    try {
      const response = await fetch("/api/stripe/checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gameId ? { ...order, gameId } : order),
      });
      const data = await response.json();
      if (!response.ok) {
        // The accept step did not clear server-side (second tab, stale page): send them back through it.
        if (response.status === 412 && data.pendingAcceptances) {
          await reload();
          throw new Error(data.error ?? "Please accept the Terms first.");
        }
        throw new Error(data.error ?? "Could not start checkout.");
      }
      window.location.assign(data.url);
    } catch (caught) {
      setError(messageOf(caught, "Could not start checkout."));
      setPendingKey(null);
    }
  };

  const gate = { documents: pendingDocuments, checked, setChecked, onAccept: acceptDocuments };
  return { gate, loading, pendingKey, error, setError, notice, checkout };
}

export function LegalGate({
  heading,
  action,
  documents,
  checked,
  setChecked,
  onAccept,
}: {
  heading: string;
  action: string;
  documents: LegalDocument[];
  checked: Record<string, boolean>;
  setChecked: Dispatch<SetStateAction<Record<string, boolean>>>;
  onAccept: () => Promise<void>;
}) {
  return (
    <div className="support-panel-legal">
      <h2><ShieldCheck size={16} /> {heading}</h2>
      {documents.map((doc) => (
        <div className="support-panel-legal-doc" key={doc.slug}>
          <h3>{doc.title}</h3>
          <p className="support-panel-legal-summary">{doc.body[0]}</p>
          {doc.body.length > 1 && (
            <details className="support-panel-legal-details">
              <summary>Read the rest</summary>
              {doc.body.slice(1).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </details>
          )}
          <label className="support-panel-legal-checkbox">
            <input
              type="checkbox"
              checked={Boolean(checked[doc.slug])}
              onChange={(event) => setChecked((current) => ({ ...current, [doc.slug]: event.target.checked }))}
            />
            <span>I have read and agree to the {doc.title}.</span>
          </label>
        </div>
      ))}
      <button
        type="button"
        className="primary-action"
        disabled={!documents.every((doc) => checked[doc.slug])}
        onClick={() => { selectSound(); void onAccept(); }}
      >
        {action}
      </button>
    </div>
  );
}
