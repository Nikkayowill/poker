import "server-only";
import { adminClient } from "./supabase-admin";
import { LEGAL_DOCUMENT_SLUGS, currentVersion, type LegalDocumentSlug } from "@/lib/legal/documents";

declare global {
  var __riverRoomLegalAcceptances: Set<string> | undefined;
}

const memoryAcceptances = globalThis.__riverRoomLegalAcceptances ?? new Set<string>();
globalThis.__riverRoomLegalAcceptances = memoryAcceptances;

function memoryKey(profileId: string, slug: LegalDocumentSlug, version: number): string {
  return `${profileId}:${slug}:${version}`;
}

/** Idempotent: accepting twice is a no-op. */
export async function recordAcceptance(profileId: string, slug: LegalDocumentSlug): Promise<void> {
  const version = currentVersion(slug);
  const supabase = adminClient();
  if (!supabase) {
    memoryAcceptances.add(memoryKey(profileId, slug, version));
    return;
  }
  const { error } = await supabase.from("legal_acceptances").upsert(
    { profile_id: profileId, document: slug, version },
    { onConflict: "profile_id,document,version", ignoreDuplicates: true },
  );
  if (error) throw new Error(`Could not record acceptance: ${error.message}`);
}

export async function hasAcceptedCurrent(profileId: string, slug: LegalDocumentSlug): Promise<boolean> {
  const version = currentVersion(slug);
  const supabase = adminClient();
  if (!supabase) {
    return memoryAcceptances.has(memoryKey(profileId, slug, version));
  }
  const { data, error } = await supabase
    .from("legal_acceptances")
    .select("profile_id")
    .eq("profile_id", profileId)
    .eq("document", slug)
    .eq("version", version)
    .maybeSingle();
  if (error) throw new Error(`Could not check acceptance: ${error.message}`);
  return data !== null;
}

export async function pendingAcceptances(profileId: string): Promise<LegalDocumentSlug[]> {
  const results = await Promise.all(
    LEGAL_DOCUMENT_SLUGS.map((slug) => hasAcceptedCurrent(profileId, slug)),
  );
  return LEGAL_DOCUMENT_SLUGS.filter((_, index) => !results[index]);
}
