"use client";

import type { LucideIcon } from "lucide-react";
import { Puzzle, Spade, Trophy } from "lucide-react";
import type { PlayerProfile } from "@/lib/profile/types";
import { ProfileAvatar } from "@/components/profile/profile-avatar";

export const TAB_LABELS = ["Play", "Ante Up", "Leaderboard", "Profile"] as const;
export const TAB_COUNT = TAB_LABELS.length;

const TAB_ICONS: readonly LucideIcon[] = [Spade, Puzzle, Trophy];

export const LOBBY_PANE_STORAGE_KEY = "stackchips:lobby-pane";

export function TabBar({
  activeIndex,
  onSelect,
  profile,
}: {
  /** null when the current screen doesn't map onto any of the four tabs. */
  activeIndex: number | null;
  onSelect: (index: number) => void;
  profile: PlayerProfile;
}) {
  return (
    <nav className="mshell-nav" aria-label="Lobby sections">
      {TAB_LABELS.map((name, index) => {
        const Icon = TAB_ICONS[index];
        const active = index === activeIndex;
        return (
          <button
            key={name}
            type="button"
            className={`mshell-nav-item${active ? " mshell-nav-on" : ""}`}
            aria-current={active ? "page" : undefined}
            onClick={() => onSelect(index)}
          >
            {Icon
              ? (
                <span className="mshell-nav-icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.8} fill={active ? "currentColor" : "none"} />
                </span>
              )
              : (
                <span className="mshell-nav-icon" aria-hidden="true">
                  <ProfileAvatar
                    profile={{ ...profile, avatarCosmetic: profile.equipped.avatar2d }}
                    className="mshell-nav-avatar"
                  />
                </span>
              )}
            <span className="mshell-nav-label">{name}</span>
          </button>
        );
      })}
    </nav>
  );
}
