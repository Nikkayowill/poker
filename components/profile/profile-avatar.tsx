"use client";

import clsx from "clsx";
import Image from "next/image";
import { avatarFace, cosmeticById } from "@/lib/cosmetics/catalog";
import type { PlayerProfile } from "@/lib/profile/types";

export type AvatarView = Pick<PlayerProfile, "displayName" | "initials" | "avatarUrl" | "avatarPreset" | "accent">
  & { avatarCosmetic: string };

export function ProfileAvatar({
  profile,
  className,
}: {
  profile: AvatarView;
  className?: string;
}) {
  const artwork = cosmeticById(profile.avatarCosmetic) ? avatarFace(profile.avatarCosmetic) : null;
  return (
    <span
      className={clsx(
        "profile-avatar",
        className,
        profile.avatarUrl ? "has-avatar-image" : "has-avatar-figure",
      )}
      style={{
        "--avatar-accent": profile.accent,
        ...(profile.avatarUrl ? { backgroundImage: `url("${profile.avatarUrl}")` } : {}),
      } as React.CSSProperties}
      role="img"
      aria-label={`${profile.displayName}'s avatar`}
    >
      {!profile.avatarUrl && (
        <>
          <span className="avatar-initials">{profile.initials}</span>
          {artwork && (
            <Image
              src={artwork}
              alt=""
              fill
              sizes="72px"
              className="avatar-art"
            />
          )}
        </>
      )}
    </span>
  );
}
