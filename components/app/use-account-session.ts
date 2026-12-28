"use client";

import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { browserPlatform } from "@/components/shell/browser-only";
import { accountsEnabled, authClient } from "@/lib/auth/client";
import { reportOAuthStart, reportStrayAuthCode } from "@/lib/auth/oauth-diagnostics";
import { oauthCallbackUrl, passwordResetCallbackUrl } from "@/lib/auth/oauth-redirect";
import { signOutSibling } from "@/lib/auth/site-session";
import {
  SESSION_ENTRY_OPENED_KEY,
  browserSessionStorage,
  clearSessionContinuity,
  markAccountLinkAnnounced,
  markEntryOpened,
  shouldAnnounceAccountLink,
} from "@/lib/profile/session-continuity";
import type { PlayerProfile } from "@/lib/profile/types";
import { readRememberAuthSession, setRememberAuthSession } from "@/lib/supabase/browser-client";

interface Options {
  setError: (message: string | null) => void;
  setAuthNotice: (message: string | null) => void;
  setProfile: (profile: PlayerProfile | null) => void;
  loadProfile: () => Promise<unknown>;
  profileLoading: boolean;
  onAccountLinked: () => void;
  /** Runs once the server session is gone, before the profile is cleared. */
  onSigningOut: () => void;
}

/** Signing in, up and out, and linking a signed-in account to this browser's profile. */
export function useAccountSession({
  setError,
  setAuthNotice,
  setProfile,
  loadProfile,
  profileLoading,
  onAccountLinked,
  onSigningOut,
}: Options) {
  const [authReady, setAuthReady] = useState(!accountsEnabled());
  const [restoreConflict, setRestoreConflict] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [signInPending, setSignInPending] = useState(false);
  const linkedAccountIdRef = useRef<string | null>(null);
  const accountLinkPromiseRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setRememberSession(readRememberAuthSession()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  // The server reads Supabase's session cookie itself. For Google this repeats what the callback did;
  // linkAuthenticatedUser is idempotent.
  const linkAccount = useCallback(async (accountId: string) => {
    try {
      const response = await fetch("/api/auth/link", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save your progress.");
      setProfile(data.profile);
      onAccountLinked();
      const storage = browserSessionStorage();
      if (shouldAnnounceAccountLink(storage, accountId)) {
        markAccountLinkAnnounced(storage, accountId);
        setAuthNotice(
          data.restored
            ? "Welcome back — your Gold, profile, and collection are ready."
            : "Progress secured — this profile now travels with your account.",
        );
      }
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your progress.");
      return false;
    } finally {
      setSignInPending(false);
    }
  }, [onAccountLinked, setAuthNotice, setError, setProfile]);

  useEffect(() => {
    if (profileLoading) return;
    const client = authClient();
    if (!client) return;

    let active = true;
    const restore = async (session: Session | null) => {
      if (!active || !session?.access_token) {
        if (active) setAuthReady(true);
        return;
      }
      const accountId = session.user.id;
      if (linkedAccountIdRef.current === accountId) {
        if (accountLinkPromiseRef.current) await accountLinkPromiseRef.current;
        if (active) setAuthReady(true);
        return;
      }
      linkedAccountIdRef.current = accountId;
      const linkPromise = linkAccount(accountId);
      accountLinkPromiseRef.current = linkPromise;
      const linked = await linkPromise;
      if (accountLinkPromiseRef.current === linkPromise) accountLinkPromiseRef.current = null;
      if (!linked) linkedAccountIdRef.current = null;
      if (active) setAuthReady(true);
    };

    // getSession resolves the already-cached cookie/browser state without
    // changing layouts. Auth events use the same path for the OAuth return.
    void client.auth.getSession()
      .then(({ data }) => restore(data.session))
      .catch(() => {
        if (active) setAuthReady(true);
      });
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        linkedAccountIdRef.current = null;
        if (active) setAuthReady(true);
        return;
      }
      void restore(session);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [linkAccount, profileLoading]);

  /**
   * An authorization code landing here instead of /auth/callback came from a stale bundle or deployment. Report
   * it, and say so if it cannot be redeemed.
   */
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("code")) return;
    if (window.location.pathname !== "/") return;
    const client = authClient();
    if (!client) return;

    let active = true;
    const timer = window.setTimeout(() => {
      void client.auth.getSession().then(({ data }) => {
        if (!active) return;
        reportStrayAuthCode(Boolean(data.session));
        window.history.replaceState(null, "", window.location.pathname);
        if (!data.session) {
          setError("That sign-in link was for a different address. Please sign in again.");
        }
      });
    }, 2_000);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [setError]);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("authError")) return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(
      () => setError("Google sign-in could not be completed. Please try again."),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [setError]);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("resetError")) return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(
      () => setError("That password reset link is invalid or has expired. Please request a new one."),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [setError]);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("entered")) return;
    window.history.replaceState(null, "", window.location.pathname);
    markEntryOpened(browserSessionStorage());
  }, []);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("restoreConfirm")) return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(() => setRestoreConflict(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const signIn = async (): Promise<void> => {
    // Reopen email entry without clearing guest progress. Google OAuth
    // cannot run in an embedded WebView.
    if (browserPlatform() !== "web") {
      try {
        browserSessionStorage()?.removeItem(SESSION_ENTRY_OPENED_KEY);
        window.location.assign("/");
      } catch {
        setError("Could not open sign-in. Please reopen the app.");
      }
      return;
    }
    const client = authClient();
    if (!client) return;
    setError(null);
    setSignInPending(true);
    setRememberAuthSession(rememberSession);
    try {
      await applySessionPreference();
      const callbackUrl = oauthCallbackUrl();
      reportOAuthStart(callbackUrl);
      const { error: signInError } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });
      if (signInError) throw signInError;
    } catch (caught) {
      console.error(
        "Google OAuth sign-in failed:",
        caught instanceof Error ? caught.message : caught,
      );
      setSignInPending(false);
      setError("Could not open Google sign-in. Try again.");
    }
  };

  const signInWithEmail = async (email: string, password: string, captchaToken?: string) => {
    const client = authClient();
    if (!client) return;
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      const { error: signInError } = await client.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken },
      });
      if (signInError) throw signInError;
    } catch (caught) {
      setSignInPending(false);
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    }
  };

  const signUpWithEmail = async (email: string, password: string, captchaToken?: string) => {
    const client = authClient();
    if (!client) return;
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      const { data, error: signUpError } = await client.auth.signUp({
        email,
        password,
        options: { captchaToken },
      });
      if (signUpError) throw signUpError;
      if (!data.session) {
        setSignInPending(false);
        setAuthNotice("Check your email to confirm your account, then sign in.");
      }
    } catch (caught) {
      setSignInPending(false);
      setError(caught instanceof Error ? caught.message : "Could not create your account.");
    }
  };

  /** Never reveals whether an account exists for that email. */
  const requestPasswordReset = async (email: string, captchaToken?: string) => {
    const client = authClient();
    if (!client) return;
    try {
      const { error: resetRequestError } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: passwordResetCallbackUrl(),
        captchaToken,
      });
      if (resetRequestError) throw resetRequestError;
    } catch (caught) {
      console.error(
        "Password reset request failed:",
        caught instanceof Error ? caught.message : caught,
      );
      setError("Could not send a reset email right now. Please try again in a moment.");
    }
  };

  const applySessionPreference = async () => {
    setRememberAuthSession(rememberSession);
    const response = await fetch("/api/auth/session-preference", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ remember: rememberSession }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error ?? "Could not save your sign-in preference.");
  };

  const continueWithAccount = async () => {
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      markEntryOpened(browserSessionStorage());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the lobby.");
    } finally {
      setSignInPending(false);
    }
  };

  const signOut = async () => {
    setError(null);
    // The cookie is the credential the server trusts, so clear it along with the provider session.
    await authClient()?.auth.signOut().catch(() => {});
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
    void signOutSibling();
    onSigningOut();
    linkedAccountIdRef.current = null;
    setProfile(null);
    clearSessionContinuity(browserSessionStorage());
    setAuthNotice("Signed out — you can keep playing as a guest on this browser.");
    await loadProfile().catch(() => {});
  };

  const continueAsGuest = async () => {
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      markEntryOpened(browserSessionStorage());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the lobby.");
    } finally {
      setSignInPending(false);
    }
  };

  const confirmRestoreConflict = async () => {
    setRestoreConflict(false);
    setSignInPending(true);
    try {
      const response = await fetch("/api/auth/link", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not sign in.");
      setProfile(data.profile);
      markEntryOpened(browserSessionStorage());
      const storage = browserSessionStorage();
      if (shouldAnnounceAccountLink(storage, data.profile.id)) {
        markAccountLinkAnnounced(storage, data.profile.id);
        setAuthNotice("Welcome back — your Gold, profile, and collection are ready.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setSignInPending(false);
    }
  };

  const cancelRestoreConflict = async () => {
    setRestoreConflict(false);
    await authClient()?.auth.signOut().catch(() => {});
  };

  return {
    authReady,
    signInPending,
    rememberSession,
    setRememberSession,
    restoreConflict,
    signIn,
    signInWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    continueWithAccount,
    continueAsGuest,
    signOut,
    confirmRestoreConflict,
    cancelRestoreConflict,
  };
}
