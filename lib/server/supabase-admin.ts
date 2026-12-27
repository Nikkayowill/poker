import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readSupabaseRuntimeConfig } from "./runtime-config";

let client: SupabaseClient | null | undefined;

/**
 * The service-role client. Its own module because game-store.ts and stats-store.ts would otherwise import each
 * other.
 */
export function adminClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  const config = readSupabaseRuntimeConfig();
  if (!config) {
    client = null;
    return client;
  }
  client = createClient(config.url, config.serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}
