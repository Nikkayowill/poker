import type { EquippedCosmetics } from "@/lib/cosmetics/catalog";

export const avatarPresets = [
  { id: "ace" },
  { id: "crown" },
  { id: "diamond" },
  { id: "lucky" },
  { id: "bolt" },
  { id: "river" },
] as const;

export const profileAccents = [
  "#e7c66a",
  "#c08dff",
  "#ff9e78",
  "#79c9ff",
  "#65d6a2",
  "#f08ca7",
] as const;

export type AvatarPreset = (typeof avatarPresets)[number]["id"];

export interface PlayerProfile {
  /** Stable, safe-to-share identifier, distinct from the HttpOnly session token, which never reaches JavaScript. */
  id: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  avatarPreset: AvatarPreset;
  equipped: EquippedCosmetics;
  accent: string;
  createdAt: string;
  updatedAt: string;
  /** Persistent currency spent on table buy-ins; 1 Gold = 1 chip. */
  goldBalance: number;
  unlimitedGold: boolean;
  /** ISO timestamp of the last successful daily-Gold claim, or null if never claimed. */
  lastDailyClaimAt: string | null;
  lastBackstopAt: string | null;
  isRegistered: boolean;
  stackacresAccess: boolean;
  stackacresFree?: boolean;
  adminBadge: boolean;
  /**
   * When the onboarding tour finished or was skipped. Server-side because an installed iOS app has separate
   * storage from Safari.
   */
  onboardingTourCompletedAt: string | null;
}

export interface PublicProfileSummary {
  id: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  avatarPreset: AvatarPreset;
  avatarCosmetic: string;
  accent: string;
}

export interface ProfileUpdate {
  displayName: string;
  avatarPreset: AvatarPreset;
  accent: string;
  clearUpload?: boolean;
}
