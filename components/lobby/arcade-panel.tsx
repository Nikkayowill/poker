"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { Gamepad2 } from "lucide-react";
import type { PlayerProfile } from "@/lib/profile/types";
import { ARCADE_GAMES, arcadeFloorSummary, arcadeBlockedReason, playRailGames, toArcadeWallet } from "@/lib/arcade/games";
import { gameOnSound } from "@/lib/audio/ui-sounds";

export function ArcadePanel({
  profile,
  style,
}: {
  profile: PlayerProfile | null;
  style?: CSSProperties;
}) {
  const summary = arcadeFloorSummary(ARCADE_GAMES);
  const wallet = toArcadeWallet(profile);
  const { featuredDuel, cards } = playRailGames(ARCADE_GAMES);
  const games = featuredDuel ? [featuredDuel, ...cards] : cards;

  return (
    <section className="hub-tile hub-tile-arcade" style={style} aria-labelledby="arcade-heading">
      <div className="arcade-head">
        <Gamepad2 size={16} aria-hidden="true" />
        <div className="arcade-head-copy">
          <strong id="arcade-heading">Ante Up</strong>
          <small>
            {summary.free} free to play · {summary.staked} staked in Gold
          </small>
        </div>
      </div>

      <ul className="arcade-links">
        {games.map((game) => {
          const blocked = arcadeBlockedReason(game, wallet);
          return (
            <li key={game.id}>
              {blocked === null && game.href ? (
                <Link className="arcade-link" href={game.href} prefetch={false} onClick={gameOnSound}>
                  {game.name}
                </Link>
              ) : (
                <span className="arcade-link arcade-link-locked" aria-disabled="true">
                  {game.name}
                  {blocked === "insufficient-gold" ? " · Low Gold" : ""}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <div className="arcade-see-all">
        Your balance
        <span className="arcade-see-all-wallet" data-tour="gold-balance">
          {wallet.unlimitedGold ? "Unlimited" : wallet.goldBalance.toLocaleString()} Gold
        </span>
      </div>
    </section>
  );
}
