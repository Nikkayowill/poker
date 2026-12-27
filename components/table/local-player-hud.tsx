"use client";

import { RankJewel } from "@/components/profile/rank-jewel";
import { useProgression } from "@/components/profile/use-progression";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import type { PlayerProfile } from "@/lib/profile/types";
import type { ReactionId } from "@/lib/game/reaction-channel";
import { formatStack } from "@/lib/scene/stack-display";
import { ReactionButton } from "./table-reactions";

/** A poker chip, not a coin -- this reads the table stack, not the Gold
 * wallet the navbar's Coins icon already means. */
function ChipGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="currentColor" opacity="0.22" />
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.3" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <rect
          key={deg}
          x="11"
          y="1.4"
          width="2"
          height="3.6"
          rx="1"
          fill="currentColor"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
    </svg>
  );
}

export function LocalPlayerHud({
  name,
  stack,
  bigBlind,
  stackInBigBlinds,
  profile,
  handLabel,
  onSendReaction,
  reactionCooldown,
  activeReaction,
}: {
  name: string;
  stack: number;
  bigBlind: number;
  stackInBigBlinds: boolean;
  profile: PlayerProfile | null;
  handLabel?: string | null;
  onSendReaction?: (reactionId: ReactionId) => void;
  reactionCooldown?: boolean;
  activeReaction?: ReactionId | null;
}) {
  const data = useProgression();
  const progression = data?.progression ?? null;
  const avatar = profile ? (
    <ProfileAvatar profile={{ ...profile, avatarCosmetic: profile.equipped.avatar2d }} />
  ) : (
    <span className="player-hud-portrait-fallback" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );

  return (
    <div className="player-hud">
      <div className="player-hud-portrait">
        {onSendReaction ? (
          <ReactionButton
            onSend={onSendReaction}
            disabled={reactionCooldown ?? false}
            trigger={avatar}
            activeReaction={activeReaction}
          />
        ) : avatar}
        {progression && (
          <span className="player-hud-level" title={progression.tier.name}>
            <RankJewel tier={progression.tier.id} size={26} label={progression.tier.name} />
          </span>
        )}
      </div>

      <div className="player-hud-body">
        <span className="player-hud-name">{name}</span>

        {progression && (
          <div
            className="player-hud-xp-track"
            role="progressbar"
            aria-label="Progress to next tier"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progression.ratio * 100)}
          >
            <div
              className="player-hud-xp-fill"
              style={{ width: `${Math.round(progression.ratio * 100)}%` }}
            />
          </div>
        )}

        <span className="player-hud-cash">
          <ChipGlyph />
          {stackInBigBlinds ? formatStack(stack, bigBlind, true) : `$${stack.toLocaleString()}`}
        </span>
      </div>

      {handLabel && (
        <span className="player-hud-hand-strength" aria-live="polite">
          {handLabel}
        </span>
      )}
    </div>
  );
}
