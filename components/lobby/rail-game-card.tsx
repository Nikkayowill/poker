"use client";

import Link from "next/link";
import { GamePreview } from "@/components/arcade/game-preview";
import { markEmbeddedFloorNav } from "@/components/arcade/floor-back-link";
import { arcadeBlockedReason, type ArcadeGame, type ArcadeWallet } from "@/lib/arcade/games";
import { gameOnSound } from "@/lib/audio/ui-sounds";

export function RailGameCard({ game, wallet }: { game: ArcadeGame; wallet: ArcadeWallet }) {
  const blocked = arcadeBlockedReason(game, wallet);
  const isDuel = game.kind === "duel";
  const body = (
    <>
      <span className="mshell-game-screen">
        <GamePreview id={game.id} />
      </span>
      <strong>{game.name}</strong>
      <small className={isDuel ? "mshell-game-kind mshell-game-kind-duel" : "mshell-game-kind"}>
        {blocked === "insufficient-gold" ? "Low Gold" : isDuel ? "Duel" : "Solo"}
      </small>
    </>
  );

  if (blocked === null && game.href) {
    return (
      <Link
        className="mshell-card mshell-game-card"
        href={game.href}
        prefetch={false}
        onClick={() => {
          gameOnSound();
          markEmbeddedFloorNav();
        }}
      >
        {body}
      </Link>
    );
  }

  return (
    <div className="mshell-card mshell-game-card mshell-row-locked" aria-disabled="true">
      {body}
    </div>
  );
}
