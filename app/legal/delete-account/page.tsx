"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function DeleteAccountPage() {
  const [status, setStatus] = useState<"idle" | "sending" | "queued" | "login" | "failed">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    try {
      const response = await fetch("/api/account/deletion", {
        method: "POST",
        headers: { "X-Request-Account-Deletion": "confirm" },
      });
      if (response.status === 401) return setStatus("login");
      setStatus(response.status === 202 && (await response.json()).queued ? "queued" : "failed");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · Privacy</p>
          <h1>Delete your StackChips account</h1>
        </div>
        <Link className="legal-page-back" href="/legal/privacy">Privacy Policy</Link>
      </header>
      <article className="legal-page-document">
        <p>Sign in to the account you want to delete. This request covers your entire StackChips account, including all StackAcres saves, Gold, collection and game history. To remove just one farm, use the save picker in StackAcres.</p>
        <p>Submitting this request does not cancel recurring support payments. To stop renewals, follow the <Link href="/legal/support">monthly support cancellation steps</Link>. We must resolve active subscriptions before we can complete deletion.</p>
        <p>We review requests manually. Your account stays active until we complete deletion. Once processed, deletion is permanent. We keep records required for legal, tax or accounting purposes, such as payment history.</p>
        <p>Deletion does not clear local files like StackDead scores. To remove those, clear site data on each device after deletion.</p>
        {status === "queued" ? (
          <p role="status">Your request is queued for manual processing. Your account is still active until deletion is complete.</p>
        ) : (
          <form onSubmit={submit}>
            <label><input type="checkbox" required /> I want to permanently delete my signed-in account and its data.</label>
            <p><button className="legal-page-back" disabled={status === "sending"} type="submit">
              {status === "sending" ? "Sending…" : "Request account deletion"}
            </button></p>
            {status === "login" && <p role="alert"><Link href="/">Sign in from the lobby</Link>, then return here to submit your request.</p>}
            {status === "failed" && <p role="alert">We couldn’t confirm your request. Please try again. Sending twice is safe.</p>}
          </form>
        )}
        <p>Playing as a guest or unable to sign in? Email <a href="mailto:support@stackchips.app">support@stackchips.app</a> for help verifying your account.</p>
        <Link href="/">Back to StackChips</Link>
      </article>
    </main>
  );
}
