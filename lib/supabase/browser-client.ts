"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasSupabasePublicConfig, readSupabasePublicKey, readSupabaseUrl } from "./public-env";

const REMEMBER_AUTH_KEY = "stackchips:remember-auth";

export function readRememberAuthSession(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(REMEMBER_AUTH_KEY) !== "false";
}

export function setRememberAuthSession(remember: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(REMEMBER_AUTH_KEY, String(remember));
}

/**
 * The one browser client. Its session lives in cookies, so the OAuth callback and every server request can read
 * it.
 */
let client: SupabaseClient | null = null;

export function browserSupabase(): SupabaseClient | null {
  const url = readSupabaseUrl();
  const key = readSupabasePublicKey();
  if (!url || !key) return null;
  if (!client) {
    client = createBrowserClient(url, key);
  }
  return client;
}

export function supabaseConfigured(): boolean {
  return hasSupabasePublicConfig();
}
