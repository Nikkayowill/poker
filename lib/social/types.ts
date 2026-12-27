import type { AvatarPreset } from "@/lib/profile/types";
import type { HeadToHeadRecord } from "@/lib/server/head-to-head-store";

/** Wire types live here because the store behind them is server-only. */

export interface FriendSummary {
  profileId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  avatarPreset: AvatarPreset;
  accent: string;
  since: string;
  duelRecord: HeadToHeadRecord | null;
}

export interface PendingRequest {
  id: string;
  profileId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  avatarPreset: AvatarPreset;
  accent: string;
  createdAt: string;
}

export interface RecentOpponent {
  profileId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  avatarPreset: AvatarPreset;
  accent: string;
  duelRecord: HeadToHeadRecord;
}

export interface FriendsOverview {
  friends: FriendSummary[];
  incoming: PendingRequest[];
  outgoing: PendingRequest[];
  recentOpponents: RecentOpponent[];
}

export interface PendingTableInvite {
  id: string;
  /** The other party: always the inviter, since these are inbound only. */
  profileId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  avatarPreset: AvatarPreset;
  accent: string;
  gameId: string;
  smallBlind: number;
  bigBlind: number;
  createdAt: string;
  expiresAt: string;
}
