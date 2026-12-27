"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase, supabaseConfigured } from "@/lib/supabase/browser-client";

/**
 * The browser Supabase client, for signing in only; gameplay runs on the HttpOnly session cookie. Null when
 * Supabase is not configured.
 */
export function authClient(): SupabaseClient | null {
  return browserSupabase();
}

export function accountsEnabled(): boolean {
  return supabaseConfigured();
}
