"use client";

import { memo } from "react";
import clsx from "clsx";
import Image from "next/image";
import type { PublicSeat } from "@/lib/game/types";
import { avatarFace } from "@/lib/cosmetics/catalog";
import { dealDelayMs } from "@/lib/game/deal-choreography";
import { isBotAway, isChallengeableSeat } from "@/lib/game/seat-presence";
import { isWinningCard } from "@/lib/game/winning-cards";
import { reactionLabel } from "@/lib/game/reaction-channel";
import type { SeatReaction } from "@/lib/game/use-table-reactions";
import type { SeatArtBox } from "@/lib/scene/seat-art";
import { formatStack } from "@/lib/scene/stack-display";
import { ChallengeSeatControl } from "./challenge-seat-control";
import { PlayingCard } from "./playing-card";
import { SeatTimer } from "./seat-timer";
import { ReactionEmote } from "./table-reactions";

export function SeatFigure({
  seat,
  active,
  turnStartedAt,
  turnDeadlineAt,
  reaction,
}: {
  seat: PublicSeat;
  active: boolean;
  turnStartedAt: string | null;
  turnDeadlineAt: string | null;
  reaction?: SeatReaction | null;
}) {
  return (
    <div className={clsx("seat-figure", active && "seat-figure-active")}>
      {seat.avatarUrl
        ? (
          <span
            className="seat-figure-photo"
            style={{ backgroundImage: `url("${seat.avatarUrl}")` }}
            role="img"
            aria-label={`${seat.name}'s avatar`}
          />
        )
        : (
          <Image
            src={avatarFace(seat.avatarCosmetic)}
            alt=""
            fill
            sizes="180px"
            className="seat-figure-art"
          />
        )}
      {active && !seat.isMine && (
        <SeatTimer startedAt={turnStartedAt} deadlineAt={turnDeadlineAt} />
      )}
      {reaction && (
        <span
          key={reaction.key}
          className={`seat-reaction-emote reaction-emote-${reaction.reactionId}`}
          role="status"
          aria-label={`${seat.name} reacted: ${reactionLabel(reaction.reactionId)}`}
        >
          <ReactionEmote reactionId={reaction.reactionId} />
        </span>
      )}
    </div>
  );
}

function SeatCards({
  seat,
  handNumber,
  folded,
  isWinner,
  dealSlot,
  dealSeatCount,
  dealVector,
  winningKeys,
}: {
  seat: PublicSeat;
  handNumber: number;
  folded: boolean;
  isWinner: boolean;
  dealSlot: number;
  dealSeatCount: number;
  dealVector: { dx: number; dy: number } | null;
  winningKeys: string | null;
}) {
  return (
    <div
      className={clsx("seat-cards", seat.isMine && "own-cards", isWinner && "winning-cards")}
      style={dealVector
        ? ({ "--deal-x": `${dealVector.dx}px`, "--deal-y": `${dealVector.dy}px` } as React.CSSProperties)
        : undefined}
    >
      {!folded && seat.holeCards.map((card, index) => (
        <span
          className={clsx(
            "dealt-card-shell",
            isWinner && winningKeys && (isWinningCard(winningKeys, card)
              ? "dealt-card-winning"
              : "dealt-card-spent"),
          )}
          key={`${handNumber}-${index}`}
          style={{ animationDelay: `${dealDelayMs(dealSlot, index, dealSeatCount)}ms` }}
        >
          {/* This seat's own back, not the table's. */}
          <PlayingCard
            card={card}
            small={!seat.isMine}
            large={seat.isMine}
            back={seat.cardBackCosmetic}
          />
        </span>
      ))}
    </div>
  );
}

function SeatNameplate({
  seat,
  isWinner,
  smallBlind,
  bigBlind,
  stackInBigBlinds,
  turnStartedAt,
  turnDeadlineAt,
  opponentHud,
}: {
  seat: PublicSeat;
  isWinner: boolean;
  smallBlind: number;
  bigBlind: number;
  stackInBigBlinds: boolean;
  turnStartedAt: string | null;
  turnDeadlineAt: string | null;
  opponentHud: boolean;
}) {
  const blind = seat.isSmallBlind
    ? { abbreviation: "SB", name: "Small Blind", amount: smallBlind }
    : seat.isBigBlind
      ? { abbreviation: "BB", name: "Big Blind", amount: bigBlind }
      : null;
  const away = isBotAway(seat);
  const challenge = isChallengeableSeat(seat) && seat.profileId
    ? <ChallengeSeatControl profileId={seat.profileId} displayName={seat.name} />
    : null;
  if (!seat.isMine && opponentHud) {
    const action = seat.lastAction
      && !/^(small blind|big blind)/i.test(seat.lastAction)
      ? (seat.lastAction.startsWith("Timed out")
        ? seat.lastAction.split(" · ").at(-1)
        : seat.lastAction.split(" · ")[0].replace(/^Raise to$/, "Raise"))
      : null;
    const statusLabel = action ? action.toUpperCase() : seat.name;
    const started = Date.parse(turnStartedAt ?? "");
    const deadline = Date.parse(turnDeadlineAt ?? "");
    const hasTurnTimer = Number.isFinite(started) && Number.isFinite(deadline) && deadline > started;

    return (
      <div className="seat-plate seat-opponent-hud">
        {challenge}
        {seat.adminBadge && <span className="seat-admin-tag">Admin</span>}
        {seat.isCurrent && hasTurnTimer ? (
          <SeatTimer
            startedAt={turnStartedAt}
            deadlineAt={turnDeadlineAt}
            pill
          >
            <strong className="seat-status-label">{statusLabel}</strong>
          </SeatTimer>
        ) : (
          <span className="seat-status-idle">{statusLabel}</span>
        )}
        {!away && (
          <span className="seat-status-stack" aria-label={`${seat.stack.toLocaleString()} chips`}>
            {formatStack(seat.stack, bigBlind, stackInBigBlinds)}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="seat-plate">
      {challenge}
      {seat.adminBadge && <span className="seat-admin-tag">Admin</span>}
      <div className="seat-name-row">
        <strong>{seat.name}</strong>
        {seat.isMine && <span className="you-chip">You</span>}
        {blind && (
          <span
            className="blind-label"
            aria-label={`${blind.name}, ${blind.amount.toLocaleString()} chips`}
            title={`${blind.name}: ${blind.amount.toLocaleString()} chips`}
          >
            <b>{blind.abbreviation}</b>
            <span>{blind.amount.toLocaleString()}</span>
          </span>
        )}
      </div>
      <div className="seat-stack-row">
        {away
          ? <span className="seat-away-badge">Sitting out</span>
          : (
            <span
              className={clsx("seat-stack", isWinner && "seat-stack-win")}
              aria-label={`${seat.stack.toLocaleString()} chips`}
            >
              <span className="chip-dot" />
              <strong>{formatStack(seat.stack, bigBlind, stackInBigBlinds)}</strong>
            </span>
          )}
        {seat.isCurrent && seat.isMine && (
          <SeatTimer startedAt={turnStartedAt} deadlineAt={turnDeadlineAt} large />
        )}
      </div>
    </div>
  );
}

export const PlayerSeat = memo(function PlayerSeat({
  seat,
  placement,
  handNumber,
  winAmount,
  smallBlind,
  bigBlind,
  stackInBigBlinds,
  turnStartedAt,
  turnDeadlineAt,
  elementRef,
  seatStyle,
  dealSlot,
  dealSeatCount,
  dealVector,
  winningKeys,
  reaction,
  racetrackArt,
  isFarLeftSeat,
}: {
  seat: PublicSeat;
  placement: string;
  handNumber: number;
  winAmount?: number;
  smallBlind: number;
  bigBlind: number;
  stackInBigBlinds: boolean;
  dealSlot: number;
  dealSeatCount: number;
  /** Offset from this seat to the deck, measured; null until that has happened. */
  dealVector: { dx: number; dy: number } | null;
  winningKeys: string | null;
  turnStartedAt: string | null;
  turnDeadlineAt: string | null;
  elementRef?: (el: HTMLElement | null) => void;
  /** Computed position and stacking order around the tilted table plane. */
  seatStyle?: React.CSSProperties;
  reaction?: SeatReaction | null;
  /** A child of this seat so the cards can draw behind it and the nameplate in front. */
  racetrackArt?: { src: string; mirror: boolean; box: SeatArtBox } | null;
  isFarLeftSeat?: boolean;
}) {
  const folded = seat.status === "folded" || seat.status === "out";
  const away = isBotAway(seat);
  const isWinner = winAmount !== undefined;
  const seatNear = Number((seatStyle as Record<string, string | number> | undefined)?.["--seat-near"] ?? 1);
  const isFarSeat = Number.isFinite(seatNear) && seatNear < 0.38;
  const cards = (
    <SeatCards
      seat={seat}
      handNumber={handNumber}
      folded={folded}
      isWinner={isWinner}
      dealSlot={dealSlot}
      dealSeatCount={dealSeatCount}
      dealVector={dealVector}
      winningKeys={winningKeys}
    />
  );
  const figure = (
    <SeatFigure
      seat={seat}
      active={seat.isCurrent}
      turnStartedAt={turnStartedAt}
      turnDeadlineAt={turnDeadlineAt}
      reaction={reaction}
    />
  );
  const racetrackArtEl = racetrackArt ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="racetrack-seat-art"
      src={racetrackArt.src}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{
        width: `${racetrackArt.box.width.toFixed(1)}px`,
        height: `${racetrackArt.box.height.toFixed(1)}px`,
        transform: racetrackArt.mirror ? "translateX(-50%) scaleX(-1)" : "translateX(-50%)",
      }}
    />
  ) : null;
  const adminLabel = seat.adminBadge && racetrackArt ? (
    <span className="seat-admin-label" aria-hidden="true">Admin</span>
  ) : null;
  const nameplate = (
    <SeatNameplate
      seat={seat}
      isWinner={isWinner}
      smallBlind={smallBlind}
      bigBlind={bigBlind}
      stackInBigBlinds={stackInBigBlinds}
      turnStartedAt={turnStartedAt}
      turnDeadlineAt={turnDeadlineAt}
      opponentHud={placement === "seat-ring"}
    />
  );
  const handStrength = seat.isMine && seat.handLabel
    ? <span className="hand-strength" aria-live="polite">{seat.handLabel}</span>
    : null;

  return (
    <article
      ref={elementRef}
      className={clsx(
        "player-seat",
        placement,
        seat.isMine && "seat-mine",
        seat.isCurrent && "seat-current",
        seat.isSmallBlind && "seat-small-blind",
        seat.isBigBlind && "seat-big-blind",
        folded && "seat-muted",
        away && "seat-away",
        isWinner && "seat-winner",
        isFarSeat && "seat-far",
        isFarLeftSeat && "seat-far-left",
      )}
      style={{ "--seat-accent": seat.accent, ...seatStyle } as React.CSSProperties}
    >
      {figure}
      {cards}
      {racetrackArtEl}
      {adminLabel}
      {handStrength}
      {nameplate}
      {seat.streetBet > 0 && <span className="table-bet">${seat.streetBet}</span>}
      {isWinner && <span className="win-amount-float">+{winAmount.toLocaleString()}</span>}
    </article>
  );
}, (previous, next) => (
  previous.seat === next.seat
  && previous.placement === next.placement
  && previous.handNumber === next.handNumber
  && previous.winAmount === next.winAmount
  && previous.smallBlind === next.smallBlind
  && previous.bigBlind === next.bigBlind
  && previous.turnStartedAt === next.turnStartedAt
  && previous.turnDeadlineAt === next.turnDeadlineAt
  && previous.seatStyle === next.seatStyle
  && previous.dealSlot === next.dealSlot
  && previous.dealSeatCount === next.dealSeatCount
  && previous.reaction?.key === next.reaction?.key
  && previous.dealVector?.dx === next.dealVector?.dx
  && previous.dealVector?.dy === next.dealVector?.dy
  && previous.winningKeys === next.winningKeys
  && previous.racetrackArt?.src === next.racetrackArt?.src
  && previous.racetrackArt?.mirror === next.racetrackArt?.mirror
));
