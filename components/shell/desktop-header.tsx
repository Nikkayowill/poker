"use client";

import Link from "next/link";
import { Coins, LayoutGrid, Settings2, Trophy } from "lucide-react";
import type { PlayerProfile } from "@/lib/profile/types";
import { StackChipsLogo } from "@/components/brand/stackchips-logo";
import { GoldBadge } from "@/components/profile/gold-badge";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { Menu, type MenuItem } from "@/components/nav/menu";
import { useAppShell } from "@/components/shell/app-shell";
import { useHidePurchases } from "@/components/shell/browser-only";

export function DesktopHeader({ profile }: { profile: PlayerProfile }) {
  const { musicEnabled, toggleMenuMusic } = useAppShell();
  const hidePurchases = useHidePurchases();

  const items: MenuItem[] = [
    { kind: "link", label: "Collection", href: "/collection", icon: <LayoutGrid size={15} /> },
    ...(hidePurchases ? [] : [{ kind: "link" as const, label: "Buy Gold", href: "/store/gold", icon: <Coins size={15} /> }]),
    { kind: "link", label: "Leaderboard", href: "/leaderboard", icon: <Trophy size={15} /> },
    { kind: "separator" },
    {
      kind: "action",
      label: musicEnabled ? "Menu music: On" : "Menu music: Off",
      onSelect: toggleMenuMusic,
    },
    { kind: "separator" },
    { kind: "link", label: "Manage account", href: "/", icon: <Settings2 size={15} /> },
  ];

  return (
    <header className="app-shell-header">
      <Link href="/" className="wordmark wordmark-mark-only" aria-label="StackChips home">
        <StackChipsLogo className="header-logo" />
      </Link>
      <div className="header-actions">
        <GoldBadge profile={profile} />
        <Menu
          label="Open player menu"
          trigger={
            <span className="app-menu-profile-trigger">
              <ProfileAvatar profile={{ ...profile, avatarCosmetic: profile.equipped.avatar2d }} />
              <strong className="app-menu-player-name">{profile.displayName}</strong>
            </span>
          }
          items={items}
        />
      </div>
    </header>
  );
}
