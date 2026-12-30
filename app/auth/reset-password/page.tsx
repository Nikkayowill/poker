"use client";

import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";

type Status = "checking" | "ready" | "no-session" | "saved";

/** Null once signed in, otherwise what to tell the player. */
async function openResetLink(tokenHash: string): Promise<string | null> {
  try {
    const response = await fetch("/api/auth/recovery-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tokenHash }),
    });
    if (response.ok) return null;
    if (response.status === 400) return "That link has expired or was already used. Ask for a new one.";
    return "Could not open your reset link. Please try again in a moment.";
  } catch {
    return "Could not save that password. Check your connection.";
  }
}

/** Null once saved, otherwise what to tell the player. */
async function savePassword(password: string): Promise<string | null> {
  try {
    const response = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data?.samePassword) {
      return "That is already your password. Your other devices are signed out, but pick a new one if someone else knows it.";
    }
    if (response.ok) return null;
    return data?.error ?? "Could not save that password. Please try again.";
  } catch {
    return "Could not save that password. Check your connection.";
  }
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const fromLink = new URLSearchParams(window.location.search).get("token_hash");
    if (fromLink) {
      tokenRef.current = fromLink;
      window.history.replaceState(null, "", window.location.pathname);
    }
    const client = authClient();
    // A reset link wins over whoever is already signed in here.
    void (tokenRef.current || !client
      ? Promise.resolve(Boolean(tokenRef.current))
      : client.auth.getSession().then(({ data }) => Boolean(data.session)))
      .then((ready) => {
        if (active) setStatus(ready ? "ready" : "no-session");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (status !== "no-session") return;
    router.replace("/");
  }, [status, router]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("Those two passwords don't match.");
      return;
    }
    selectSound();
    setSaving(true);
    void (async () => {
      if (tokenRef.current) {
        const problem = await openResetLink(tokenRef.current);
        if (problem) return problem;
        // The token works once, so a second try saves with the session it opened.
        tokenRef.current = null;
      }
      return savePassword(password);
    })().then((problem) => {
      setSaving(false);
      if (problem) {
        setError(problem);
        return;
      }
      setStatus("saved");
      window.setTimeout(() => router.replace("/"), 1_400);
    });
  };

  return (
    <div className="app-root">
      <main className="account-entry-page">
        <section className="account-entry-card" aria-labelledby="reset-password-title">
          <header className="entry-head">
            <h1 id="reset-password-title">Set a new password</h1>
            {status === "checking" && (
              <p className="account-entry-status" role="status">
                <LoaderCircle className="account-entry-spinner" size={15} />
                Checking your reset link…
              </p>
            )}
            {status === "ready" && (
              <p>Choose a new password for your StackChips account.</p>
            )}
            {status === "saved" && (
              <p>Password updated, and your other devices are signed out. Taking you back in…</p>
            )}
          </header>

          {status === "ready" && (
            <form className="account-email-form account-entry-actions" onSubmit={submit}>
              <label className="entry-field">
                <span>New password</span>
                <div className="entry-field-input">
                  <input
                    type={passwordVisible ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                    value={password}
                    disabled={saving}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                  />
                  <button
                    type="button"
                    className="entry-field-toggle"
                    disabled={saving}
                    aria-label={passwordVisible ? "Hide password" : "Show password"}
                    onClick={() => { tapSound(); setPasswordVisible((visible) => !visible); }}
                  >
                    {passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <label className="entry-field">
                <span>Confirm password</span>
                <input
                  type={passwordVisible ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Type it again"
                  value={confirmPassword}
                  disabled={saving}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                />
              </label>
              <button type="submit" className="account-primary-action" disabled={saving}>
                {saving
                  ? <><LoaderCircle className="account-entry-spinner" size={17} /> Saving…</>
                  : <>Save new password <ArrowRight size={17} /></>}
              </button>
              {error && <p className="account-entry-error" role="alert">{error}</p>}
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
