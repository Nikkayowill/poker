"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import type { BetaAccess } from "@/lib/stackacres/beta";
import { AccountPanel } from "./stackacres-account";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

async function checkAccess(apply: boolean, signal: AbortSignal): Promise<BetaAccess> {
  const response = await fetch("/api/account/stackacres-beta", {
    signal, cache: "no-store",
    ...(apply ? { method: "POST", headers: { "X-Request-Beta": "1" } } : {}),
  });
  const data = await response.json();
  if (!data.status || (!response.ok && response.status !== 403)) throw new Error("Access unavailable");
  return data;
}

export function StackAcresBetaPanel({ onClose, onApproved }: { onClose: () => void; onApproved: () => void }) {
  const [access, setAccess] = useState<BetaAccess | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef<AbortController | null>(null);

  const check = useCallback(async (apply = false) => {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    setFailed(false);
    try {
      const next = await checkAccess(apply, controller.signal);
      if (controller.signal.aborted) return;
      if (next.status === "approved") onApproved();
      else setAccess(next);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setBusy(false);
      }
    }
  }, [onApproved]);

  useEffect(() => {
    const timer = window.setTimeout(() => void check(), 0);
    return () => {
      window.clearTimeout(timer);
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [check]);

  if (access?.status === "signin") {
    return <AccountPanel notice={null} conflicted={false} onClose={onClose} />;
  }
  return <RequestDialog access={access} busy={busy} failed={failed} onClose={onClose} check={check} />;
}

function RequestDialog({ access, busy, failed, onClose, check }: {
  access: BetaAccess | null;
  busy: boolean;
  failed: boolean;
  onClose: () => void;
  check: (apply?: boolean) => Promise<void>;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const status = access?.status;
  useEffect(() => {
    if (status !== "pending" && status !== "verify") return;
    const refresh = () => { if (!document.hidden) void check(); };
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [status, check]);

  return createPortal(
    <div className="profile-overlay sa-account-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal sa-account" role="dialog" aria-modal="true" aria-labelledby="beta-title">
        <button ref={closeButtonRef} type="button" className="modal-close" aria-label="Close" onClick={onClose}>
          <StackAcresPixelIcon name="close" />
        </button>
        <div className="sa-account-conflict">
          <h2 id="beta-title">StackAcres private beta</h2>
          {!access && !failed && <p role="status">Checking your account…</p>}
          {status === "verify" && <p>Confirm your email to request access. Open the verification link in your inbox, then return here.</p>}
          {status === "eligible" && <p>Request an invitation for this account. The game owner will see your player name and ID.</p>}
          {status === "pending" && <p role="status">Your request is waiting for approval. Share your Player ID privately with the game owner. This screen checks automatically. You can also come back and press Play later.</p>}
          {status === "declined" && <p>This account hasn’t been approved for the beta. Contact the game owner if you think this is a mistake.</p>}
          {status === "blocked" && <p>This account cannot play. Contact support@stackchips.app for help.</p>}
          {access && "playerId" in access && <p className="sa-beta-id">Player ID <code>{access.playerId}</code></p>}
          {failed && <p role="alert">Couldn’t confirm your access. Check your connection and try again.</p>}
          <div className="sa-save-confirm-actions">
            {status === "eligible" && (
              <button type="button" className="sa-save-keep" disabled={busy} onClick={() => void check(true)}>
                {busy ? "Sending…" : "Request access"}
              </button>
            )}
            {(failed || status === "pending" || status === "verify") && (
              <button type="button" className="sa-save-keep" disabled={busy} onClick={() => void check()}>Check again</button>
            )}
          </div>
        </div>
      </section>
    </div>,
    document.querySelector(".sa-theme") ?? document.body,
  );
}
