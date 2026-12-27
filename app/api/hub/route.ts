import { NextRequest, NextResponse } from "next/server";
import { getAchievementsView } from "@/lib/server/achievement-store";
import { readPendingHeadsUpInviteFor } from "@/lib/server/heads-up-service";
import { getActiveHeadsUpTableFor } from "@/lib/server/heads-up-store";
import { getMissionsView } from "@/lib/server/mission-store";
import { listNotifications } from "@/lib/server/notifications-store";
import { ensureProfile } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { getPendingTableInvites, TABLE_INVITE_TTL_MS } from "@/lib/server/table-invite-store";
import { HUB_SECTIONS, type HubPayload, type HubSection } from "@/lib/hub/types";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

/** Every polled lobby readout in one request, so an idle lobby makes one call instead of six. */

const POLL_LIMIT_PER_MINUTE = 60;

function parseSections(request: NextRequest): HubSection[] {
  const raw = request.nextUrl.searchParams.get("include");
  if (!raw) return [];
  const asked = new Set(raw.split(","));
  return HUB_SECTIONS.filter((section) => asked.has(section));
}

async function headsUpInvitesFor(profile: { id: string; isRegistered: boolean }) {
  if (!profile.isRegistered) return [];
  if (await getActiveHeadsUpTableFor(profile.id)) return [];
  return readPendingHeadsUpInviteFor(profile.id);
}

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "hub:read", POLL_LIMIT_PER_MINUTE, 60 * 1000);
  if (limited) return limited;

  const sections = parseSections(request);
  if (sections.length === 0) {
    return NextResponse.json({ error: "Ask for at least one section." }, { status: 400 });
  }

  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

    const profile = await ensureProfile(token);
    const payload: HubPayload = {};

    const wants = (section: HubSection) => sections.includes(section);

    await Promise.all([
      wants("notifications")
        ? listNotifications(profile.id).then((data) => { payload.notifications = data; })
        : null,
      wants("missions")
        ? getMissionsView(profile.id).then((data) => { payload.missions = data; })
        : null,
      wants("achievements")
        ? getAchievementsView(profile.id).then((data) => { payload.achievements = data; })
        : null,
      wants("invites")
        ? (profile.isRegistered ? getPendingTableInvites(profile.id) : Promise.resolve([]))
          .then((invites) => { payload.invites = { invites, ttlMs: TABLE_INVITE_TTL_MS }; })
        : null,
      wants("headsUp")
        ? headsUpInvitesFor(profile).then((invites) => { payload.headsUp = { invites }; })
        : null,
    ].filter(Boolean));

    return NextResponse.json(payload);
  } catch (error) {
    const message = publicErrorMessage(error, "Could not load your lobby.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
