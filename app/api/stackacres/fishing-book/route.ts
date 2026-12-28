import { NextRequest, NextResponse } from "next/server";
import { toArcadeErrorResponse } from "@/lib/server/arcade-request";
import { ensurePlayerAndFarmSave, stackAcresActionGate } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { readStackAcresFishingBook, writeStackAcresFishingBook } from "@/lib/server/stackacres-fishing-book-store";
import { farmTarget } from "@/lib/server/stackacres-save-slot-context";
import { mergeBooks, parseBook, sameBook } from "@/lib/stackacres/fishing-trips";

export const runtime = "nodejs";

/** A full book is a few kilobytes. Anything near this is not one. */
const MAX_BOOK_BYTES = 16 * 1024;
const WRITE_ATTEMPTS = 3;

/**
 * The fishing book of the farm in play: a keepsake, so the best fish and the tags follow the account to another
 * phone. Read-only: it stores nothing.
 */
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:fishing-book:read", 30, 60 * 1000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();
  try {
    const { farmProfileId } = await ensurePlayerAndFarmSave(token, farmTarget(request));
    return NextResponse.json({ book: (await readStackAcresFishingBook(farmProfileId)).book });
  } catch (error) {
    return toArcadeErrorResponse(error, "Could not open your fishing book.");
  }
}

/**
 * Joins the book a device sends with the one already kept, and answers the result. Joined, never replaced, so a
 * phone that has been away cannot wipe what a computer caught since. The book is checked against its own rules
 * first, and nothing in it is ever read for Gold, goods or skill.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:fishing-book:save", 20, 60 * 1000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token) return stackacresLocked();
  const gate = await stackAcresActionGate(token);
  if (!gate.access) return stackacresLocked();
  if (gate.banned) return NextResponse.json({ error: "This account can't do that." }, { status: 403 });

  const raw = await request.text().catch(() => "");
  if (raw.length === 0 || Buffer.byteLength(raw, "utf8") > MAX_BOOK_BYTES) {
    return NextResponse.json({ error: "That isn't a fishing book." }, { status: 400 });
  }
  let sent: unknown = null;
  try {
    sent = (JSON.parse(raw) as { book?: unknown } | null)?.book;
  } catch {
    sent = null;
  }
  const book = parseBook(sent);
  if (!book) return NextResponse.json({ error: "That isn't a fishing book." }, { status: 400 });

  try {
    const { farmProfileId } = await ensurePlayerAndFarmSave(token, farmTarget(request));
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
      const kept = await readStackAcresFishingBook(farmProfileId);
      const joined = kept.book ? mergeBooks(book, kept.book) : book;
      if (kept.book && sameBook(joined, kept.book)) return NextResponse.json({ book: joined });
      if (await writeStackAcresFishingBook(farmProfileId, kept.version, joined, new Date())) {
        return NextResponse.json({ book: joined });
      }
    }
    return NextResponse.json({ error: "Your fishing book was busy. It will save on your next catch." }, { status: 409 });
  } catch (error) {
    return toArcadeErrorResponse(error, "Could not save your fishing book.");
  }
}
