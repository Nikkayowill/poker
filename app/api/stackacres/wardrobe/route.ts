import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buyOwnedItem, listOwnedCosmetics } from "@/lib/server/cosmetics-store";
import { ensurePlayerAndFarmSave, stackAcresActionGate } from "@/lib/server/profile-store";
import { publicErrorMessage } from "@/lib/server/public-error";
import { ArcadeRequestError, toArcadeErrorResponse } from "@/lib/server/arcade-request";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken, withRequestSessionCookie } from "@/lib/server/session";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { readFarmerWardrobe, writeFarmerWardrobe } from "@/lib/server/wardrobe-store";
import { readStackAcresRevival } from "@/lib/server/stackacres-revival-store";
import { farmTarget } from "@/lib/server/stackacres-save-slot-context";
import { WARDROBE_CATALOGUE } from "@/lib/stackacres/wardrobe/catalogue";
import { earnedCosmetics } from "@/lib/stackacres/wardrobe/earned";
import { normalizeLook, readWardrobe, wardrobeCosmeticId, wardrobeItem } from "@/lib/stackacres/wardrobe/look";
import { OUTFIT_SLOTS, type FarmerWardrobeState } from "@/lib/stackacres/wardrobe/types";

export const runtime = "nodejs";

/**
 * Who the wardrobe is for. The look and anything bought with Gold are the
 * player's, the same in every save. A piece Town Revival hands out is earned
 * by one farm, so it comes from the save that is open (its cookie, set when
 * the save was picked on the title screen).
 */
interface WardrobeOwners {
  playerId: string;
  farmProfileId: string;
}

/** Wardrobe items this player can wear here, as player_cosmetics ids: what they bought, plus what this save's Town Revival earned. */
async function ownedWardrobe({ playerId, farmProfileId }: WardrobeOwners): Promise<Set<string>> {
  const [bought, stages] = await Promise.all([listOwnedCosmetics(playerId), readStackAcresRevival(farmProfileId)]);
  return new Set([...bought.filter((id) => id.startsWith("farmer:")), ...earnedCosmetics(stages)]);
}

async function wardrobeView(owners: WardrobeOwners) {
  const [{ raw, revision }, owned] = await Promise.all([readFarmerWardrobe(owners.playerId), ownedWardrobe(owners)]);
  return {
    wardrobe: readWardrobe(raw, WARDROBE_CATALOGUE, owned),
    owned: [...owned],
    // Never saved a look: the farm offers "make your farmer" once.
    chosen: raw !== undefined,
    // What a save must quote back, so a stale copy cannot overwrite a newer one.
    revision,
  };
}

/** The farmer's look, saved outfits and bought extras. Read-only: never mints a session. */
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:wardrobe:read", 60, 60 * 1000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();
  try {
    const { player, farmProfileId } = await ensurePlayerAndFarmSave(token, farmTarget(request));
    return NextResponse.json(await wardrobeView({ playerId: player.id, farmProfileId }));
  } catch (error) {
    return toArcadeErrorResponse(error, "Could not load your look.");
  }
}

const lookSchema = z.object({ body: z.string(), picks: z.record(z.string(), z.unknown()) });
const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save-look"), look: lookSchema, expectedRevision: z.number().int().min(1) }),
  z.object({
    action: z.literal("save-outfit"),
    slot: z.number().int().min(0).max(OUTFIT_SLOTS - 1),
    look: lookSchema.nullable(),
    expectedRevision: z.number().int().min(1),
  }),
  z.object({ action: z.literal("buy"), item: z.string().min(1).max(64) }),
]);

/**
 * Wearing a look, saving or clearing an outfit slot, or buying an extra. Every
 * look is checked against the catalogue and what the player owns; a paid item
 * is priced from the catalogue on the server and bought in one locked step.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:wardrobe:act", 30, 60 * 1000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token) return stackacresLocked();
  const gate = await stackAcresActionGate(token);
  if (!gate.access) return stackacresLocked();
  if (gate.banned) return NextResponse.json({ error: "This account can't do that." }, { status: 403 });

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send a valid wardrobe action." }, { status: 400 });
  const body = parsed.data;

  try {
    const { player: profile, farmProfileId } = await ensurePlayerAndFarmSave(token, farmTarget(request));
    const owners: WardrobeOwners = { playerId: profile.id, farmProfileId };
    if (body.action === "buy") {
      const item = wardrobeItem(WARDROBE_CATALOGUE, body.item);
      if (!item || item.price === null) {
        return NextResponse.json({ error: "That isn't for sale." }, { status: 400 });
      }
      const owned = await ownedWardrobe(owners);
      if (owned.has(wardrobeCosmeticId(item.id))) {
        return NextResponse.json({ error: "You already have that." }, { status: 409 });
      }
      const bought = await buyOwnedItem(token, profile, wardrobeCosmeticId(item.id), item.price);
      return withRequestSessionCookie(request, NextResponse.json({ ...(await wardrobeView(owners)), profile: { ...bought.profile, id: farmProfileId } }), token);
    }

    const [{ raw }, owned] = await Promise.all([readFarmerWardrobe(profile.id), ownedWardrobe(owners)]);
    // Kept as stored, so saving here never strips a piece another save earned. Only what is worn now is checked.
    const current = readWardrobe(raw, WARDROBE_CATALOGUE, null);
    const look = body.look === null ? null : normalizeLook(body.look, WARDROBE_CATALOGUE, owned);
    if (body.look !== null && look === null) {
      return NextResponse.json({ error: "That look isn't available." }, { status: 400 });
    }
    let next: FarmerWardrobeState;
    if (body.action === "save-look") {
      next = { ...current, look: look! };
    } else {
      const outfits = [...current.outfits];
      outfits[body.slot] = look;
      next = { ...current, outfits };
    }
    const saved = await writeFarmerWardrobe(profile.id, next, body.expectedRevision);
    if (!saved.ok) {
      // Another screen saved first. Send what is stored now so the client shows it instead of guessing.
      return withRequestSessionCookie(
        request,
        NextResponse.json(
          { error: "Your look changed on another screen. Showing the latest.", code: "REVISION_CONFLICT", ...(await wardrobeView(owners)) },
          { status: 409 },
        ),
        token,
      );
    }
    return withRequestSessionCookie(request, NextResponse.json(await wardrobeView(owners)), token);
  } catch (error) {
    if (error instanceof ArcadeRequestError) return toArcadeErrorResponse(error, "Could not save your look.");
    return NextResponse.json({ error: publicErrorMessage(error, "Could not save your look.") }, { status: 400 });
  }
}
