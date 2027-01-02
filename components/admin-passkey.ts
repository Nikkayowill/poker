"use client";

import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import type { confirmationPaths } from "@/lib/admin-access";

async function submit(body: unknown) {
  const response = await fetch("/api/admin/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Could not verify sign-in.");
  return data;
}

export async function verifyAdmin(body: unknown) {
  const start = await submit(body);
  if (!start.options) return start;
  if (!window.PublicKeyCredential) throw new Error("Use a browser with passkey support over HTTPS.");
  const response = await (start.purpose === "register"
    ? startRegistration({ optionsJSON: start.options })
    : startAuthentication({ optionsJSON: start.options })
  ).catch(() => { throw new Error("Passkey verification was cancelled or unavailable. Try again."); });
  return submit({ response });
}

export async function confirmedPost(path: typeof confirmationPaths[number], payload: unknown) {
  const body = JSON.stringify(payload);
  const proof = await verifyAdmin({ confirm: path, body });
  if (!proof.local && !proof.confirmation) throw new Error("Verify this action again.");
  return fetch(path, {
    method: "POST", body, headers: {
      "Content-Type": "application/json", "x-admin-confirmation": proof.confirmation ?? "",
    },
  });
}
