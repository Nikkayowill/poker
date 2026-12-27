/** Accepts either env var name, so a deployment can move from the anon key to a publishable key and back. */

/** New name first: a deployment that has migrated should not keep using a stale legacy key it left behind. */
export function readSupabasePublicKey(): string {
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (publishable) return publishable;
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
}

export function readSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
}

export function hasSupabasePublicConfig(): boolean {
  return Boolean(readSupabaseUrl() && readSupabasePublicKey());
}
