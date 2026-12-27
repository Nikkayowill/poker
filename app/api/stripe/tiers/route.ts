import { NextRequest, NextResponse } from "next/server";
import { LEGAL_DOCUMENTS, LEGAL_DOCUMENT_SLUGS } from "@/lib/legal/documents";
import { listSupportTiers } from "@/lib/server/stripe";
import { latestStripeSubscription } from "@/lib/server/stripe-store";
import { ensureProfile } from "@/lib/server/profile-store";
import { pendingAcceptances } from "@/lib/server/legal-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stripe:tiers", 60, 60 * 1000);
  if (limited) return limited;
  try {
    // Rendering the panel must not create a player. Checkout is where a
    // real session is required, and it enforces that itself.
    const token = readSessionToken(request);
    const profile = token ? await ensureProfile(token) : null;
    const [options, pending, membership] = await Promise.all([
      listSupportTiers(),
      profile ? pendingAcceptances(profile.id) : Promise.resolve([...LEGAL_DOCUMENT_SLUGS]),
      profile ? latestStripeSubscription(profile.id) : Promise.resolve(null),
    ]);
    return NextResponse.json({
      options,
      membership,
      pendingAcceptances: pending,
      pendingDocuments: pending.map((slug) => LEGAL_DOCUMENTS[slug]),
    });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load support options.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
