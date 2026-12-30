"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePageZoomGuard } from "./use-page-zoom-guard";
import { AccountEntryCard } from "@/components/auth/account-entry-card";
import { useAppShell } from "@/components/shell/app-shell";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { tapSound } from "@/lib/audio/ui-sounds";
import { accountsEnabled, authClient } from "@/lib/auth/client";
import { oauthCallbackUrl, passwordResetCallbackUrl } from "@/lib/auth/oauth-redirect";
import { signOutSibling } from "@/lib/auth/site-session";
import { browserSessionStorage, clearSessionContinuity } from "@/lib/profile/session-continuity";
import { readRememberAuthSession, setRememberAuthSession } from "@/lib/supabase/browser-client";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

/** What the sign-in return routes put in the address when they send the player back. */
const RETURN_MESSAGES: Record<string, string> = {
  authError: "Sign-in could not be completed. Please try again.",
  resetError: "That password reset link is invalid or has expired. Please request a new one.",
};

const failure = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

async function post(url: string, body?: object) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Something went wrong. Please try again.");
  return data;
}

/** Signing in, out and up at StackAcres' own address. StackChips does this in its lobby. */
export function StackAcresAccount({ className }: { className?: string }) {
  const { profile } = useAppShell();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const problem = Object.keys(RETURN_MESSAGES).find((key) => params.has(key));
    const known = problem || ["signin", "restoreConfirm", "entered"].some((key) => params.has(key));
    if (!known) return;
    const timer = window.setTimeout(() => {
      window.history.replaceState(null, "", window.location.pathname);
      if (params.has("entered")) return;
      setNotice(problem ? RETURN_MESSAGES[problem] : null);
      setConflict(params.has("restoreConfirm"));
      setOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const label = profile?.isRegistered ? "Account" : "Sign in";
  return (
    <>
      <button type="button" className={className} onClick={() => { tapSound(); setNotice(null); setOpen(true); }}>
        {label}
      </button>
      {open && <AccountPanel notice={notice} conflicted={conflict} onClose={() => { setConflict(false); setOpen(false); }} />}
    </>
  );
}

function AccountPanel({ notice, conflicted, onClose }: { notice: string | null; conflicted: boolean; onClose: () => void }) {
  const { profile, profileLoading } = useAppShell();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(notice);
  const [remember, setRemember] = useState(readRememberAuthSession);
  const [conflict, setConflict] = useState(conflicted);
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  // The sheet also opens from the shop window, where nothing else is guarding it.
  usePageZoomGuard();

  const run = useCallback(async (work: () => Promise<void>, fallback: string) => {
    setMessage(null);
    setPending(true);
    try {
      await work();
    } catch (caught) {
      setMessage(failure(caught, fallback));
    }
    setPending(false);
  }, []);

  const keepPreference = async () => {
    setRememberAuthSession(remember);
    await post("/api/auth/session-preference", { remember });
  };

  // A new player means a new farm, so the page starts over with it.
  const finish = () => {
    clearSessionContinuity(browserSessionStorage());
    window.location.replace("/");
  };

  const link = async () => {
    if ((await post("/api/auth/link?ask=1"))?.conflict) setConflict(true);
    else finish();
  };

  const withGoogle = () => run(async () => {
    const client = authClient();
    if (!client) return;
    await keepPreference();
    const { error } = await client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: oauthCallbackUrl() } });
    if (error) throw error;
  }, "Could not open Google sign-in. Try again.");

  const withEmail = (email: string, password: string, captchaToken?: string) => run(async () => {
    const client = authClient();
    if (!client) return;
    await keepPreference();
    const { error } = await client.auth.signInWithPassword({ email, password, options: { captchaToken } });
    if (error) throw error;
    await link();
  }, "Could not sign in.");

  const createAccount = (email: string, password: string, captchaToken?: string) => run(async () => {
    const client = authClient();
    if (!client) return;
    await keepPreference();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { captchaToken, emailRedirectTo: oauthCallbackUrl() },
    });
    if (error) throw error;
    if (data.session) await link();
    else setMessage("Check your email to confirm your account. The link brings you back to your farm.");
  }, "Could not create your account.");

  const resetPassword = (email: string, captchaToken?: string) => run(async () => {
    const { error } = await authClient()?.auth.resetPasswordForEmail(email, {
      redirectTo: passwordResetCallbackUrl(),
      captchaToken,
    }) ?? {};
    if (error) throw new Error("Could not send a reset email right now. Please try again in a moment.");
  }, "Could not send a reset email right now. Please try again in a moment.");

  const signOut = () => run(async () => {
    await authClient()?.auth.signOut().catch(() => {});
    await post("/api/auth/signout");
    await signOutSibling();
    finish();
  }, "Could not sign out. Please try again.");

  const stayGuest = () => {
    void authClient()?.auth.signOut({ scope: "local" }).catch(() => {});
    onClose();
  };

  // Out of the title menu, whose filters and button styles would reach in here, but still inside the farm's theme.
  return createPortal(
    <div className="profile-overlay sa-account-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal sa-account" role="dialog" aria-modal="true" aria-label="Your StackAcres account">
        <button ref={closeButtonRef} type="button" className="modal-close" aria-label="Close" onClick={() => { tapSound(); onClose(); }}>
          <StackAcresPixelIcon name="close" />
        </button>
        {conflict ? (
          <div className="sa-account-conflict" role="alertdialog" aria-labelledby="sa-conflict-title">
            <h2 id="sa-conflict-title">This account already has a player</h2>
            <p>
              Signing in opens that account&apos;s farms and Gold. <strong>The guest farm on this device won&apos;t come with you.</strong>
            </p>
            <div className="sa-save-confirm-actions">
              <button type="button" className="sa-save-keep" disabled={pending} onClick={stayGuest}>Keep the guest farm</button>
              <button
                type="button"
                className="sa-save-keep"
                disabled={pending}
                onClick={() => void run(async () => { await post("/api/auth/link"); finish(); }, "Could not sign in.")}
              >
                {pending ? "Signing in…" : "Open my account"}
              </button>
            </div>
            {message && <p className="sa-save-error" role="alert">{message}</p>}
          </div>
        ) : (
          <AccountEntryCard
            farm
            ready={!profileLoading}
            accountsAvailable={accountsEnabled()}
            pending={pending}
            profile={profile}
            remember={remember}
            error={message}
            onRememberChange={setRemember}
            onSignIn={() => void withGoogle()}
            onEmailSignIn={(email, password, token) => void withEmail(email, password, token)}
            onEmailSignUp={(email, password, token) => void createAccount(email, password, token)}
            onForgotPassword={(email, token) => void resetPassword(email, token)}
            onContinueAccount={onClose}
            onContinueAsGuest={onClose}
            onSignOut={() => void signOut()}
          />
        )}
      </section>
    </div>,
    document.querySelector(".sa-theme") ?? document.body,
  );
}
