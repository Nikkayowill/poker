"use client";

import { ArrowRight, Eye, EyeOff, LoaderCircle, LogOut, Mail } from "lucide-react";
import { BrowserOnly, useBrowserPlatform } from "@/components/shell/browser-only";
import { FormEvent, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { PlayerProfile } from "@/lib/profile/types";
import { ArcadeMarquee } from "@/components/brand/arcade-marquee";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { InstallLine } from "@/components/pwa/install-line";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { TURNSTILE_SITE_KEY } from "@/lib/auth/turnstile";
import { requestPushPermissionAndSubscribe } from "@/lib/push/client";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";

const AGE_CONFIRMED_KEY = "stackchips:age-confirmed";
const ageListeners = new Set<() => void>();
let ageInMemory = false;

function readAgeConfirmed() {
  try {
    return window.localStorage.getItem(AGE_CONFIRMED_KEY) === "1";
  } catch {
    return ageInMemory;
  }
}

function subscribeAge(listener: () => void) {
  ageListeners.add(listener);
  return () => { ageListeners.delete(listener); };
}

const AGE_REQUIRED_MESSAGE = "Confirm you are 18 or older to play.";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-2.8-.4-4H24v7.3h12.1c-.2 2-1.6 5-4.5 7l-.1.3 6.5 5 .5.1c4.1-3.8 6.6-9.4 6.6-15.7z" />
      <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-6.9-5.4c-1.8 1.3-4.3 2.2-7.6 2.2-5.8 0-10.7-3.8-12.5-9.1l-.3.1-6.7 5.2-.1.3C7.9 41 15.3 46 24 46z" />
      <path fill="#FBBC05" d="M11.5 28.4c-.5-1.4-.7-2.9-.7-4.4s.3-3 .7-4.4v-.3l-6.8-5.3-.2.1A22 22 0 0 0 2 24c0 3.6.9 6.9 2.5 9.9l7-5.5z" />
      <path fill="#EA4335" d="M24 10.5c4.1 0 6.9 1.8 8.5 3.3l6.2-6C34.9 4.4 29.9 2 24 2 15.3 2 7.9 7 4.5 14.1l7 5.5C13.3 14.3 18.2 10.5 24 10.5z" />
    </svg>
  );
}

/** The legal pages live on StackChips, so the farm's own address links out to them. */
function LegalLink({ farm, to, children }: { farm: boolean; to: string; children: string }) {
  if (farm) return <a href={`${STACKCHIPS_ORIGIN}/legal/${to}`}>{children}</a>;
  return <Link href={`/legal/${to}`}>{children}</Link>;
}

export function AccountEntryCard({
  ready,
  accountsAvailable,
  pending,
  profile,
  remember,
  error,
  onRememberChange,
  onSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onContinueAccount,
  onContinueAsGuest,
  onSignOut,
  onForgotPassword,
  farm = false,
}: {
  ready: boolean;
  accountsAvailable: boolean;
  pending: boolean;
  profile: PlayerProfile | null;
  remember: boolean;
  error: string | null;
  onRememberChange: (remember: boolean) => void;
  onSignIn: () => void;
  onEmailSignIn: (email: string, password: string, captchaToken?: string) => void;
  onEmailSignUp: (email: string, password: string, captchaToken?: string) => void;
  onContinueAccount: () => void;
  onContinueAsGuest: () => void;
  onSignOut: () => void;
  onForgotPassword: (email: string, captchaToken?: string) => void;
  /** The same card at StackAcres' own address, in the farm's words and without the arcade around it. */
  farm?: boolean;
}) {
  const signedIn = Boolean(profile?.isRegistered);
  const [emailFormOpen, setEmailFormOpen] = useState(false);
  const [emailMode, setEmailMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);
  const [captchaLoadFailed, setCaptchaLoadFailed] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const native = useBrowserPlatform() === "native";
  const recoveryCodesEnabled = process.env.NEXT_PUBLIC_NATIVE_RECOVERY_CODES === "1";
  const [resetEmail, setResetEmail] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [checkingCode, setCheckingCode] = useState(false);
  const ageConfirmed = useSyncExternalStore(subscribeAge, readAgeConfirmed, () => false);
  const [ageError, setAgeError] = useState(false);

  const changeAgeConfirmed = (confirmed: boolean) => {
    setAgeError(false);
    setFormError(null);
    ageInMemory = confirmed;
    try {
      if (confirmed) window.localStorage.setItem(AGE_CONFIRMED_KEY, "1");
      else window.localStorage.removeItem(AGE_CONFIRMED_KEY);
    } catch {
    }
    ageListeners.forEach((listener) => listener());
  };

  const handleForgotPassword = () => {
    const trimmed = email.trim();
    if (!trimmed) {
      setFormError('Enter your email above, then request recovery again.');
      return;
    }
    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setFormError(
        captchaLoadFailed
          ? "Verification failed to load. Check your connection and try again."
          : "Please complete the verification below.",
      );
      return;
    }
    setFormError(null);
    selectSound();
    const token = captchaToken ?? undefined;
    setCaptchaToken(null);
    setCaptchaResetSignal((signal) => signal + 1);
    onForgotPassword(trimmed, token);
    setResetEmail(trimmed);
    setRecoveryCode("");
  };
  const busy = !ready || pending || checkingCode;
  async function verifyRecoveryCode() {
    setCheckingCode(true);
    setFormError(null);
    try {
      const result = await fetch("/api/auth/recovery-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail, code: recoveryCode.trim() }),
      });
      if (result.ok && (await result.json()).verified) {
        window.location.replace("/auth/reset-password");
        return;
      }
      setFormError(result.status === 429 ? "Please wait before trying again." : "Check the code or request a new one.");
    } catch {
      setFormError("Could not verify the code. Check your connection.");
    }
    setCheckingCode(false);
  }

  const submitEmailForm = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFormError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if ((native || emailMode === "sign-up") && !ageConfirmed) {
      setAgeError(true);
      setFormError(AGE_REQUIRED_MESSAGE);
      return;
    }
    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setFormError(
        captchaLoadFailed
          ? "Verification failed to load. Check your connection and try again."
          : "Please complete the verification below.",
      );
      return;
    }
    selectSound();
    const token = captchaToken ?? undefined;
    setCaptchaToken(null);
    setCaptchaResetSignal((signal) => signal + 1);
    if (emailMode === "sign-in") {
      onEmailSignIn(email.trim(), password, token);
    } else {
      if (!farm) void requestPushPermissionAndSubscribe();
      onEmailSignUp(email.trim(), password, token);
    }
  };

  return (
    <>
    <section className="account-entry-card" aria-labelledby="account-entry-title">
      <header className="entry-head">
        {farm ? <StackAcresLogo variant="wordmark" className="sa-account-logo" /> : <ArcadeMarquee />}
        <h1 id="account-entry-title">
          {!farm ? "Play free. Stack chips." : signedIn ? "Your StackAcres account" : "Sign up or sign in"}
        </h1>

        {!ready ? (
          <p className="account-entry-status" role="status">
            <LoaderCircle className="account-entry-spinner" size={15} />
            Checking your player session…
          </p>
        ) : signedIn ? (
          <p>
            Welcome back, <strong>{profile?.displayName}</strong>.{" "}
            {farm ? "This account holds your farm on every device." : "Your Gold, avatar, and collection are ready."}
          </p>
        ) : (
          <p>
            {farm
              ? "The private beta requires a verified account and approval. Use your StackChips account or create one to request access."
              : "Poker, duels and the daily puzzles — one wallet across all of Ante Up."}
          </p>
        )}
      </header>

      <div className="account-entry-actions">
        {signedIn ? (
          <>
            <button
              type="button"
              className="account-primary-action"
              disabled={busy}
              onClick={() => { selectSound(); onContinueAccount(); }}
            >
              {pending
                ? <><LoaderCircle className="account-entry-spinner" size={17} /> {farm ? "One moment…" : "Preparing your seat…"}</>
                : <>{farm ? "Back to the farm" : "Enter StackChips"} <ArrowRight size={17} /></>}
            </button>
            <button
              type="button"
              className="account-guest-action"
              disabled={busy || !accountsAvailable}
              onClick={() => { selectSound(); onSignOut(); }}
            >
              <LogOut size={15} /> Not you? Sign out
            </button>
          </>
        ) : (
          <>
                <label className="account-remember">
                  <input
                    type="checkbox"
                    checked={ageConfirmed}
                    disabled={busy}
                    aria-describedby={ageError ? "age-confirm-error" : undefined}
                    onChange={(event) => { selectSound(); changeAgeConfirmed(event.target.checked); }}
                  />
                  <span className="entry-switch" aria-hidden="true" />
                  <span className="entry-remember-copy">
                    <strong>I am 18 or older and meet my local age requirement</strong>
                    <small>
                      {farm ? "Required for an account." : "Required to play."} See the <LegalLink farm={farm} to="terms">Terms</LegalLink>.
                    </small>
                  </span>
                </label>
                {ageError && (
                  <p id="age-confirm-error" className="account-entry-error" role="alert">
                    {AGE_REQUIRED_MESSAGE}
                  </p>
                )}

            {accountsAvailable && (
              <>
                <BrowserOnly>
                  <button
                    type="button"
                    className={emailFormOpen ? "account-oauth-action" : "account-primary-action"}
                    disabled={busy}
                    onClick={() => {
                      if (!ageConfirmed) {
                        setAgeError(true);
                        return;
                      }
                      selectSound();
                      if (!farm) void requestPushPermissionAndSubscribe();
                      onSignIn();
                    }}
                  >
                    <GoogleMark />
                    {pending ? "Opening Google…" : "Continue with Google"}
                  </button>
                </BrowserOnly>

                <button
                  type="button"
                  className="account-email-toggle"
                  aria-expanded={emailFormOpen}
                  disabled={busy}
                  onClick={() => { selectSound(); setEmailFormOpen((open) => !open); }}
                >
                  <Mail size={17} />
                  {emailFormOpen ? "Hide email sign-in" : "Continue with Email"}
                </button>

                <div className={`account-email-panel${emailFormOpen ? " is-open" : ""}`} inert={!emailFormOpen}>
                  <div className="entry-segment" role="group" aria-label="Account action">
                    <button
                      type="button"
                      className={emailMode === "sign-in" ? "is-active" : undefined}
                      aria-pressed={emailMode === "sign-in"}
                      disabled={busy}
                      onClick={() => { selectSound(); setEmailMode("sign-in"); setFormError(null); }}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      className={emailMode === "sign-up" ? "is-active" : undefined}
                      aria-pressed={emailMode === "sign-up"}
                      disabled={busy}
                      onClick={() => { selectSound(); setEmailMode("sign-up"); setFormError(null); }}
                    >
                      Create account
                    </button>
                  </div>

                  <form className="account-email-form" onSubmit={submitEmailForm}>
                    <div className="account-email-fields">
                      <label className="entry-field">
                        <span>Email</span>
                        <input
                          type="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          value={email}
                          disabled={busy}
                          onChange={(event) => setEmail(event.target.value)}
                          required
                        />
                      </label>
                      <label className="entry-field">
                        <span>Password</span>
                        <div className="entry-field-input">
                          <input
                            type={passwordVisible ? "text" : "password"}
                            autoComplete={emailMode === "sign-in" ? "current-password" : "new-password"}
                            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                            value={password}
                            disabled={busy}
                            onChange={(event) => setPassword(event.target.value)}
                            minLength={MIN_PASSWORD_LENGTH}
                            required
                          />
                          <button
                            type="button"
                            className="entry-field-toggle"
                            disabled={busy}
                            aria-label={passwordVisible ? "Hide password" : "Show password"}
                            onClick={() => { tapSound(); setPasswordVisible((visible) => !visible); }}
                          >
                            {passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </label>
                    </div>

                    {/* Sign-in mode only: a create-account form has no
                        password to have forgotten yet. */}
                    {native && emailMode === "sign-in" && (
                      <p className="account-entry-footnote">
                        Used Google? Sign in with Google at www.stackchips.app in your browser.
                        Open Help, choose “Set app password”, then sign in here with that email and password.
                        {!recoveryCodesEnabled && " Locked out? Contact support@stackchips.app for help."}
                      </p>
                    )}
                    {emailMode === "sign-in" && (!native || recoveryCodesEnabled) && (
                      <div className="entry-forgot-row">
                        <button
                          type="button"
                          className="entry-forgot-link"
                          disabled={busy}
                          onClick={handleForgotPassword}
                        >
                          {native ? "Send a recovery code" : "Forgot password?"}
                        </button>
                        {resetEmail && !native && (
                          <span className="entry-forgot-sent" role="status">
                            Check your email for a reset link.
                          </span>
                        )}
                      </div>
                    )}

                    {native && recoveryCodesEnabled && emailMode === "sign-in" && resetEmail && (
                      <div className="account-email-fields">
                        <label>
                          Enter the code sent to {resetEmail} to set a password for that account.
                          <input inputMode="numeric" autoComplete="one-time-code" maxLength={10}
                            value={recoveryCode} onChange={event => setRecoveryCode(event.target.value)} />
                        </label>
                        <button type="button" className="account-email-toggle"
                          disabled={busy || !/^\d{6,10}$/.test(recoveryCode.trim())} onClick={verifyRecoveryCode}>
                          {checkingCode ? "Checking…" : "Verify recovery code"}
                        </button>
                      </div>
                    )}

                    <label className="account-remember">
                      <input
                        type="checkbox"
                        checked={remember}
                        disabled={busy}
                        onChange={(event) => { selectSound(); onRememberChange(event.target.checked); }}
                      />
                      <span className="entry-switch" aria-hidden="true" />
                      <span className="entry-remember-copy">
                        <strong>Stay signed in</strong>
                        <small>Remember this player on this device</small>
                      </span>
                    </label>

                    <TurnstileWidget
                      siteKey={TURNSTILE_SITE_KEY}
                      onToken={setCaptchaToken}
                      onLoadError={() => setCaptchaLoadFailed(true)}
                      resetSignal={captchaResetSignal}
                    />
                    {captchaLoadFailed && (
                      <p className="account-entry-error" role="alert">
                        Verification failed to load. Check your connection and try again.
                      </p>
                    )}

                    <button type="submit" className="account-primary-action" disabled={busy}>
                      {pending
                        ? <><LoaderCircle className="account-entry-spinner" size={17} /> {emailMode === "sign-in" ? "Signing in…" : "Creating account…"}</>
                        : emailMode === "sign-in"
                          ? <>Sign in <ArrowRight size={17} /></>
                          : <>Create account <ArrowRight size={17} /></>}
                    </button>
                    {formError && <p className="account-entry-error" role="alert">{formError}</p>}
                  </form>
                </div>
              </>
            )}

            <button
              type="button"
              className="account-guest-action"
              disabled={busy}
              onClick={() => {
                if (native && !ageConfirmed) return setAgeError(true);
                selectSound();
                onContinueAsGuest();
              }}
            >
              {farm ? "Back to title" : "Play as guest"}
            </button>

            {!accountsAvailable && (
              <p className="account-entry-error" role="status">
                {farm ? "Account sign-in is unavailable right now. Please try again later." : "Account sign-in is unavailable right now — guest play still works."}
              </p>
            )}
          </>
        )}
      </div>

      {error && <p className="account-entry-error" role="alert">{error}</p>}

      <div className="entry-scroll-footer">
        {!farm && <BrowserOnly><InstallLine /></BrowserOnly>}
        <p className="account-entry-footnote">
          Adults only (18+ or local age of majority if higher). {farm ? "Gold is virtual." : "Simulated poker uses virtual Gold."} No cash prizes, withdrawals or redemption. Guest access depends on this device’s session.
        </p>
        <a className="entry-support" href="mailto:support@stackchips.app">
          support@stackchips.app
        </a>
      </div>
    </section>

    <footer className="entry-footer">
      <nav className="entry-legal-links" aria-label="Legal">
        <LegalLink farm={farm} to="terms">Terms of Service</LegalLink>
        <LegalLink farm={farm} to="privacy">Privacy Policy</LegalLink>
        <LegalLink farm={farm} to="disclaimer">App Disclaimer</LegalLink>
      </nav>
    </footer>
    </>
  );
}
