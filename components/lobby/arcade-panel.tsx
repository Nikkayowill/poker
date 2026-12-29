"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { Gamepad2 } from "lucide-react";
import type { PlayerProfile } from "@/lib/profile/types";
import { ARCADE_GAMES, arcadeBlockedReason, toArcadeWallet, type ArcadeWallet } from "@/lib/arcade/games";
import { gameOnSound } from "@/lib/audio/ui-sounds";

const OPEN_GAMES = ARCADE_GAMES.filter((game) => game.status === "live" && game.href !== null);
const GROUPS = [
  { label: "Solo · free, or wager Gold", games: OPEN_GAMES.filter((game) => game.kind !== "duel") },
  { label: "Against another player · for Gold", games: OPEN_GAMES.filter((game) => game.kind === "duel") },
];

export function ArcadePanel({
  profile,
  style,
}: {
  profile: PlayerProfile | null;
  style?: CSSProperties;
}) {
  const wallet = toArcadeWallet(profile);

  return (
    <section className="hub-tile hub-tile-arcade" style={style} aria-labelledby="arcade-heading">
      <div className="arcade-head">
        <Gamepad2 size={16} aria-hidden="true" />
        <div className="arcade-head-copy">
          <strong id="arcade-heading">Ante Up</strong>
          <small>{OPEN_GAMES.length} games</small>
        </div>
      </div>

      {GROUPS.map((group) => (
        <div className="arcade-group" key={group.label}>
          <h3>{group.label}</h3>
          <GameLinks games={group.games} wallet={wallet} />
        </div>
      ))}

      <div className="arcade-balance">
        Your balance
        <span className="arcade-balance-amount" data-tour="gold-balance">
          {wallet.unlimitedGold ? "Unlimited" : wallet.goldBalance.toLocaleString()} Gold
        </span>
      </div>
    </section>
  );
}

function GameLinks({ games, wallet }: { games: typeof OPEN_GAMES; wallet: ArcadeWallet }) {
  return (
    <ul className="arcade-links">
      {games.map((game) => (
        <li key={game.id}>
          {arcadeBlockedReason(game, wallet) === null && game.href ? (
            <Link className="arcade-link" href={game.href} prefetch={false} onClick={gameOnSound}>{game.name}</Link>
          ) : (
            <span className="arcade-link arcade-link-locked" aria-disabled="true">{game.name} · Low Gold</span>
          )}
        </li>
      ))}
    </ul>
  );
}
