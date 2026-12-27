/** Wire types live here because the stores behind them are server-only. */

import type { AchievementsPayload } from "@/lib/achievements/types";
import type { MissionsPayload } from "@/lib/missions/types";
import type { NotificationsPayload } from "@/lib/notifications/types";
import type { HeadsUpTableView } from "@/lib/server/heads-up-service";
import type { PendingTableInvite } from "@/lib/social/types";

export const HUB_SECTIONS = [
  "notifications",
  "missions",
  "achievements",
  "invites",
  "headsUp",
] as const;

export type HubSection = (typeof HUB_SECTIONS)[number];

export interface HubPayload {
  notifications?: NotificationsPayload;
  missions?: MissionsPayload;
  achievements?: AchievementsPayload;
  invites?: { invites: PendingTableInvite[]; ttlMs: number };
  headsUp?: { invites: HeadsUpTableView[] };
}
