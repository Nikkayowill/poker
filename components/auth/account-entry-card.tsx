"use client";

import { ArrowRight, Eye, EyeOff, LoaderCircle, LogOut, Mail } from "lucide-react";
import { BrowserOnly, useBrowserPlatform } from "@/components/shell/browser-only";
import { FormEvent, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { PlayerProfile } from "@/lib/profile/types";
import { ArcadeMarquee } from "@/components/brand/arcade-marquee";
import { InstallLine } from "@/components/pwa/install-line";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { TURNSTILE_SITE_KEY } from "@/lib/auth/turnstile";
import { requestPushPermissionAndSubscribe } from "@/lib/push/client";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

const AGE_CONFIRMED_KEY = "stackchips:age-confirmed";
const ageListeners = new Set<() => void>();
// Holds the answer when storage is blocked, so the box still stays ticked.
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

/**
 * Google's mark, inline.
 *
 * Every other icon here comes from lucide, which has no Google glyph, and
 * a generic mail/key icon on the Google button is the tell that a sign-in
 * page was assembled rather than designed. Four paths, official colours.
 */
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

/**
 * The signed-out entry surface: now the *whole* signed-out page.
 *
 * The marketing sections that used to run underneath this (a game grid, nine
 * feature cards, an offer line, a CTA and a four-column footer) are gone, and
 * so is the card this sat inside: the screen is the form, standing on the
 * room's own light. What is left below the controls is the two things a
 * sign-in page is expected to carry (how to install the app, and the legal
 * line about play money) and nothing else.
 *
 * Three things about the shape here are load-bearing rather than aesthetic and
 * should survive the next redesign of it:
 *
 * 1. `.account-entry-page` (the wrapper, in lobby.tsx) and the accessible name
 *    "Play as guest" are both asserted by the e2e suite: ten specs open the
 *    app by clicking that exact button. Restyle freely; rename neither.
 * 2. One stable surface stays mounted for every auth state. A remembered
 *    session restoring must not flash a different layout before replacing it,
 *    which is why `ready` swaps the *controls* in place rather than swapping
 *    the component out.
 * 3. `.account-entry-card` keeps its class name even though it is no longer a
 *    card: it is the labelled landmark, and 04-lobby.css hangs the whole
 *    form's typography off it.
 *
 * Google leads, email follows behind a toggle: the front screen is two
 * choices (Google, Email) plus guest, and tapping Email reveals the
 * sign-in/create-account form in place. This inverts the previous ordering
 * (email always open, Google below it) on purpose — a two-button front
 * screen is the whole point of this pass, not an incidental reflow.
 */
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
  /** Requests a Supabase recovery email for the given address. */
  onForgotPassword: (email: string, captchaToken?: string) => void;
}) {
  const signedIn = Boolean(profile?.isRegistered);
  // Collapsed by default: the front screen is Google + Email + guest, and
  // this reveals the actual fields in place once Email is chosen.
  const [emailFormOpen, setEmailFormOpen] = useState(false);
  const [emailMode, setEmailMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);
  // True only once the Turnstile *script* has failed to load -- see
  // TurnstileWidget's onLoadError doc comment. The widget's own transient
  // errors don't set this; it can still recover from those on its own.
  const [captchaLoadFailed, setCaptchaLoadFailed] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const native = useBrowserPlatform() === "native";
  const recoveryCodesEnabled = process.env.NEXT_PUBLIC_NATIVE_RECOVERY_CODES === "1";
  const [resetEmail, setResetEmail] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [checkingCode, setCheckingCode] = useState(false);
  // Remembered per device so a returning Google player is not asked again.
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
      // Storage blocked: the in-memory flag carries it for this visit.
    }
    ageListeners.forEach((listener) => listener());
  };

  const handleForgotPassword = () => {
    const trimmed = email.trim();
    if (!trimmed) {
      setFormError('Enter your email above, then request recovery again.');
      return;
    }
    // Same gate submitEmailForm applies below: Supabase's captcha protection
    // (when TURNSTILE_SITE_KEY is configured) covers resetPasswordForEmail
    // too, not just signIn/signUp.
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
      // No sound on the rejected submit: the error message is the answer,
      // and a confirming click under it would say the opposite.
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
    // Tokens are single-use regardless of outcome, so the widget always gets
    // a fresh one queued up for the next attempt.
    setCaptchaToken(null);
    setCaptchaResetSignal((signal) => signal + 1);
    if (emailMode === "sign-in") {
      onEmailSignIn(email.trim(), password, token);
    } else {
      // Notification permission is asked right here, as part of creating
      // the account: not a soft prompt later, not a settings toggle nobody
      // finds. Fire-and-forget: requestPermission shows its own browser
      // dialog and never fails the account creation it's riding along with,
      // whichever way the player answers it.
      void requestPushPermissionAndSubscribe();
      onEmailSignUp(email.trim(), password, token);
    }
  };

  return (
    <>
    <section className="account-entry-card" aria-labelledby="account-entry-title">
      <header className="entry-head">
        <ArcadeMarquee />
        <h1 id="account-entry-title">Play free. Stack chips.</h1>

        {!ready ? (
          <p className="account-entry-status" role="status">
            <LoaderCircle className="account-entry-spinner" size={15} />
            Checking your player session…
          </p>
        ) : signedIn ? (
          <p>
            Welcome back, <strong>{profile?.displayName}</strong>. Your Gold,
            avatar, and collection are ready.
          </p>
        ) : (
          // One sentence, and it stays. A longer version used to explain the
          // two buttons directly underneath it ("sign in to keep it on every
          // device, or walk in as a guest"), which is a paragraph describing
          // controls a player can already see and read in less time. What is
          // left is the only line on the page that says what the product is,
          // now that the sections below it are gone.
          //
          // It costs ~55px, and the page has no room to spare: the form is
          // measured against an 818px viewport at 1440x900 and scrolls the
          // moment it passes ~760px. The type sizes around it in 04-lobby.css
          // are set to buy this line its room; enlarge them and this is
          // what falls off the bottom.
          <p>
            Poker, duels and the daily puzzles — one wallet across
            all of Ante Up.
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
                ? <><LoaderCircle className="account-entry-spinner" size={17} /> Preparing your seat…</>
                : <>Enter StackChips <ArrowRight size={17} /></>}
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
                      Required to play. See the <Link href="/legal/terms">Terms</Link>.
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
                    // Gold (the one saturated fill DESIGN.md's Single Fill Rule
                    // allows per screen) while Google is the front screen's own
                    // lead choice; steps down to the quieter oauth surface once
                    // opening the email panel below hands that one fill to its
                    // own submit button instead -- never both gold at once.
                    className={emailFormOpen ? "account-oauth-action" : "account-primary-action"}
                    disabled={busy}
                    onClick={() => {
                      if (!ageConfirmed) {
                        setAgeError(true);
                        return;
                      }
                      selectSound();
                      // This button serves both "sign in" and "create account"
                      // (Google gives no way to tell which before the redirect
                      // completes); see the note above submitEmailForm.
                      // Asking here too is harmless for a returning player:
                      // once permission is granted or denied, the browser
                      // answers instantly with no dialog on every later call.
                      void requestPushPermissionAndSubscribe();
                      onSignIn();
                    }}
                  >
                    <GoogleMark />
                    {pending ? "Opening Google…" : "Continue with Google"}
                  </button>
                </BrowserOnly>

                {/* A real toggle, not a one-way reveal: tapping it again
                    collapses the form back, same button either direction. */}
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

                {/* Stays mounted (rather than conditionally rendered) so the
                    open transition below can animate from a real height
                    instead of popping in unmounted; inert removes it from
                    the tab order and the a11y tree while collapsed without
                    touching layout the way display:none would. */}
                <div className={`account-email-panel${emailFormOpen ? " is-open" : ""}`} inert={!emailFormOpen}>
                  {/* A two-way segmented control, not a text link: which of the
                      two things the form is about to do is the single most
                      consequential fact on this screen, so it gets a control
                      that shows its state rather than one that describes it. */}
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
                    {/* Both halves of the segment sound the same: which one you
                        picked is on screen, and giving the two sides different
                        cues would imply one is the bigger commitment. */}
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
                        {/* Wrapped so the toggle can sit inside the input's own
                            box (the field is styled as one filled surface,
                            not a bordered input with a button beside it). */}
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
                    {/* Shown as soon as the failure is known, not just after a
                        rejected submit -- otherwise the only sign anything is
                        wrong is a blank strip where the widget should be. */}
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
              Play as guest
            </button>

            {!accountsAvailable && (
              <p className="account-entry-error" role="status">
                Account sign-in is unavailable right now — guest play still works.
              </p>
            )}
          </>
        )}
      </div>

      {error && <p className="account-entry-error" role="alert">{error}</p>}

      {/* Install guidance, the play-money disclosure, and a real support
          address sit with the form; the legal links come last, in the footer
          below (X-style: content in the middle, "fluff" links as the
          footer). See .entry-footer's own CSS note. */}
      <div className="entry-scroll-footer">
        <BrowserOnly><InstallLine /></BrowserOnly>
        <p className="account-entry-footnote">
          Adults only (18+ or local age of majority if higher). Simulated poker uses virtual Gold. No cash prizes, withdrawals or redemption. Guest progress stays on this device.
        </p>
        <a className="entry-support" href="mailto:support@stackchips.app">
          support@stackchips.app
        </a>
      </div>
    </section>

    {/* Sibling of .account-entry-card, not nested in it: the card's own
        `margin: auto 0` drops this row onto the bottom of the page whatever
        height the card comes out at (X-style -- content in the middle, only
        the legal links at the bottom). It is in flow, not fixed, and that is
        the fix for a reported bug -- read .entry-footer's CSS note before
        pinning it to the viewport again. */}
    <footer className="entry-footer">
      {/* Three links, not four: Kayo's call -- Supporting StackChips drops
          off the sign-in screen specifically (the page itself is untouched,
          still linked from /rewards and the lobby footer). It was also the
          long outlier that made the old 2-column grid size unevenly; three
          short links read as one clean row now instead. */}
      <nav className="entry-legal-links" aria-label="Legal">
        <Link href="/legal/terms">Terms of Service</Link>
        <Link href="/legal/privacy">Privacy Policy</Link>
        <Link href="/legal/disclaimer">App Disclaimer</Link>
      </nav>
    </footer>
    </>
  );
}
