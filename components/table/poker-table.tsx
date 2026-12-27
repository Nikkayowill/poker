"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import clsx from "clsx";
import {
  Coins, Copy, Divide, DoorOpen, History, HelpCircle, Layers, LogIn, LogOut, Settings2, Sparkles, TimerReset, Trophy, UserPlus, Volume2, VolumeX, X,
} from "lucide-react";
import type { Card, GameSnapshot, PlayerAction, PreActionType } from "@/lib/game/types";
import { betStyleLabel, type BetAnimationStyle } from "@/lib/scene/bet-style";
import { betFlightKind, type BetFlight } from "@/lib/scene/chips/bet-flight";
import type { ChipMoveKind } from "@/lib/scene/chips/chip-motion";
import { DEALER_ART_SRC, dealerSlotBox } from "@/lib/scene/table-dealer";
import { DEALER_BOX } from "@/lib/scene/dealer-art.generated";
import {
  BOARD_CARD_FLOP_OVERLAP_FRACTION,
  BOARD_CARD_REVEAL_GAP_FRACTION,
  DEALER_ANGLE_DEG,
  SEAT_COUNT,
  seatAngleDeg,
} from "@/lib/scene/table-anchors";
import { clampBoardCardWidth } from "@/lib/scene/board-clearance";
import {
  pickSeatArt,
  seatArtBox,
  seatArtCharacter,
  seatArtSlotFor,
  type SeatArtBox,
} from "@/lib/scene/seat-art";
import { resolveTableRenderer } from "@/lib/scene/table-renderer";
import { useDesktopViewport } from "@/components/use-desktop-viewport";
import { useClipboardCopy } from "@/components/use-clipboard-copy";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  radiiForTable,
  seatGeometry,
  seatZ,
} from "@/lib/game/table-geometry";
import { Menu, type MenuItem } from "@/components/nav/menu";
import { DonateButton } from "@/components/nav/donate-button";
import { StackChipsMark } from "@/components/brand/stackchips-mark";
import { tapSound } from "@/lib/audio/ui-sounds";
import type { ReactionId } from "@/lib/game/reaction-channel";
import type { SeatReaction } from "@/lib/game/use-table-reactions";
import { ReactionButton } from "./table-reactions";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { useOnboardingTour } from "@/lib/onboarding/use-onboarding-tour";
import { TABLE_TOUR_STEPS } from "@/lib/onboarding/tour-steps";
import { FriendsDrawer } from "@/components/social/friends-drawer";
import { LeaveGameConfirmModal } from "@/components/leave-game-confirm-modal";
import { ActionBar } from "./action-bar";
import { MuckDrift } from "./table-effects";
import { HandHistoryDrawer } from "./hand-history-drawer";
import { PlayerSeat } from "./player-seat";
import { LocalPlayerHud } from "./local-player-hud";
import { TableLoadingSplash } from "./table-loading-splash";
import { PlayingCard } from "./playing-card";
import { isWinningCard, winningCardKeys } from "@/lib/game/winning-cards";
import { MAX_MISSED_TURNS } from "@/lib/game/engine";
import { useHidePurchases } from "@/components/shell/browser-only";

export type ConnectionState = "connected" | "reconnecting" | "offline";

import type { RacetrackLayout } from "./scene/racetrack-scene";

const RacetrackScene = dynamic(
  () => import("./scene/racetrack-scene").then((module) => module.RacetrackScene),
  { ssr: false },
);

export const SEAT_WIDTH_RATIO = 0.26;
export const SEAT_HEIGHT_RATIO = 0.30;

const RACETRACK_SEAT_MIN_PX = 86;
const RACETRACK_SEAT_MAX_PX = 132;

/** The board card's real 63mm projection is clamped to these bounds, in CSS pixels. */
const RACETRACK_BOARD_CARD_MIN_PX = 44;
const RACETRACK_BOARD_CARD_MAX_PX = 72;

function dealerStyle(dealer: { x: number; y: number; shoulderPx: number }): React.CSSProperties {
  const box = dealerSlotBox(dealer);
  return {
    left: `${box.left.toFixed(1)}px`,
    top: `${box.top.toFixed(1)}px`,
    width: `${box.width.toFixed(1)}px`,
  };
}

/** A heads-up opponent takes one of the five six-max opponent slots rather than a separate two-seat layout. */
function headsUpOpponentSlot(gameId: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < gameId.length; i += 1) {
    hash ^= gameId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return 1 + ((hash >>> 0) % 5);
}

export function seatWidthFor(table: { width: number; height: number }, count = 6): number {
  const base = Math.min(table.width * SEAT_WIDTH_RATIO, table.height * SEAT_HEIGHT_RATIO);
  const spacingScale = count <= 6 ? 1 : Math.sin(Math.PI / count) / Math.sin(Math.PI / 6);
  return Math.round(base * spacingScale);
}

export function PokerTable({
  game,
  pending,
  error,
  onAction,
  onLeave,
  onLeaveSeat,
  profile,
  onClaimBackstop,
  onCustomize,
  connectionState,
  soundEnabled,
  onToggleSound,
  betStyle,
  onCycleBetStyle,
  stackInBigBlinds,
  onToggleStackInBigBlinds,
  landscape,
  tightLandscape,
  onSignIn,
  onSignOut,
  reactions,
  onSendReaction,
  reactionCooldown,
  armedPreAction,
  onArmPreAction,
}: {
  game: GameSnapshot;
  pending: boolean;
  error: string | null;
  onAction: (action: PlayerAction) => void;
  onLeave: () => void;
  onLeaveSeat: () => void;
  profile: PlayerProfile | null;
  onClaimBackstop: () => void;
  armedPreAction: PreActionType | null;
  onArmPreAction: (next: PreActionType | null) => void;
  onCustomize: () => void;
  connectionState: ConnectionState;
  soundEnabled: boolean;
  onToggleSound: () => void;
  betStyle: BetAnimationStyle;
  onCycleBetStyle: () => void;
  stackInBigBlinds: boolean;
  onToggleStackInBigBlinds: () => void;
  /** Is the viewport wider than it is tall? The 2.5D table is landscape-only. */
  landscape: boolean;
  tightLandscape: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  reactions: Record<string, SeatReaction>;
  onSendReaction: (reactionId: ReactionId) => void;
  reactionCooldown: boolean;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  useOnboardingTour(profile, TABLE_TOUR_STEPS, game.isSeated && game.status !== "complete");
  const activeRenderer = resolveTableRenderer();
  const isDesktopViewport = useDesktopViewport();
  const historyButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeHistory = useCallback(() => {
    setHistoryOpen(false);
    window.requestAnimationFrame(() => historyButtonRef.current?.focus());
  }, []);
  const [tableSize, setTableSize] = useState({ width: 850, height: 494 });
  const actionLayerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const wrap = tableWrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      setTableSize({ width: rect.width, height: rect.height });
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    window.addEventListener("resize", measure);
    // Safari fires orientationchange without always firing resize.
    window.addEventListener("orientationchange", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  const mySeatIndex = game.seats.findIndex((seat) => seat.isMine);
  const myCardBack = mySeatIndex >= 0 ? game.seats[mySeatIndex].cardBackCosmetic : undefined;
  // Memoized: several useMemos below key off this array's identity.
  const orderedSeats = useMemo(
    () => (mySeatIndex <= 0
      ? game.seats
      : game.seats.map((_, index) => game.seats[(mySeatIndex + index) % game.seats.length])),
    [game.seats, mySeatIndex],
  );
  const seatSlots = useMemo(
    () => (game.tournament
      ? orderedSeats.map((_, index) => (index === 0 ? 0 : headsUpOpponentSlot(game.id)))
      : orderedSeats.map((_, index) => index)),
    [game.tournament, game.id, orderedSeats],
  );
  const potRef = useRef<HTMLDivElement | null>(null);
  const seatRefs = useRef<Record<string, HTMLElement | null>>({});
  const tableWrapRef = useRef<HTMLDivElement | null>(null);
  const racetrackForegroundRef = useRef<HTMLDivElement | null>(null);
  const showFunnel = game.status === "complete" && game.winners.length > 0;
  const mySeat = mySeatIndex !== -1 ? game.seats[mySeatIndex] : null;
  const committedThisHand = mySeat?.committed ?? 0;
  const requestLeave = useCallback((action: () => void) => {
    if (committedThisHand > 0) {
      setPendingLeave(() => action);
    } else {
      action();
    }
  }, [committedThisHand]);
  const myShowdownLoss = showFunnel && mySeat?.handLabel
    && !game.winners.some((winner) => winner.seatId === mySeat.id)
    ? mySeat.handLabel
    : null;
  // Null unless the hand reached a genuine showdown: an uncontested pot has no
  // bestFive to point at, because nobody saw the cards that won it.
  const winningKeys = useMemo(
    () => (showFunnel ? winningCardKeys(game.winners) : null),
    [showFunnel, game.winners],
  );

  const dealerSeatId = game.seats.find((seat) => seat.isDealer)?.id ?? null;
  const [dealerVector, setDealerVector] = useState<{ dx: number; dy: number } | null>(null);
  const dealerMeasuredOnceRef = useRef(false);
  const [dealerAnimated, setDealerAnimated] = useState(false);
  const measureDealer = useCallback(() => {
    const wrapEl = tableWrapRef.current;
    const seatEl = dealerSeatId ? seatRefs.current[dealerSeatId] : null;
    if (!wrapEl || !seatEl) return;
    const wrapRect = wrapEl.getBoundingClientRect();
    const seatRect = seatEl.getBoundingClientRect();
    const seatStyle = getComputedStyle(seatEl);
    const towardX = Number.parseFloat(seatStyle.getPropertyValue("--seat-dx"));
    const towardY = Number.parseFloat(seatStyle.getPropertyValue("--seat-dy"));
    const AVATAR_MIN_PX = 40;
    const AVATAR_MAX_PX = 78;
    const AVATAR_WIDTH_RATIO = 0.72;
    const DEALER_PUCK_RADIUS = 12;
    const DEALER_PUCK_GAP = 24;
    const avatarDiameter = Math.min(
      AVATAR_MAX_PX,
      Math.max(AVATAR_MIN_PX, seatRect.width * AVATAR_WIDTH_RATIO),
    );
    const DEALER_PUCK_INSET = avatarDiameter / 2 + DEALER_PUCK_RADIUS + DEALER_PUCK_GAP;
    const targetX = seatRect.left + seatRect.width / 2 + towardX * DEALER_PUCK_INSET;
    const targetY = seatRect.top + seatRect.height / 2 + towardY * DEALER_PUCK_INSET;
    setDealerVector({
      dx: targetX - wrapRect.left,
      dy: targetY - wrapRect.top,
    });
    if (!dealerMeasuredOnceRef.current) {
      dealerMeasuredOnceRef.current = true;
      // Arm the glide on the next frame so the first placement snaps instead of animating.
      window.requestAnimationFrame(() => setDealerAnimated(true));
    }
  }, [dealerSeatId]);

  const [dealVectors, setDealVectors] = useState<Record<string, { dx: number; dy: number }>>({});
  const measureDealVectors = useCallback(() => {
    const anchorEl = potRef.current;
    if (!anchorEl) return;
    const anchor = anchorEl.getBoundingClientRect();
    const anchorX = anchor.left + anchor.width / 2;
    const anchorY = anchor.top + anchor.height / 2;
    setDealVectors((previous) => {
      const next: Record<string, { dx: number; dy: number }> = {};
      let changed = false;
      for (const [seatId, element] of Object.entries(seatRefs.current)) {
        if (!element) continue;
        const rect = element.getBoundingClientRect();
        const dx = Math.round(anchorX - (rect.left + rect.width / 2));
        const dy = Math.round(anchorY - (rect.top + rect.height / 2));
        next[seatId] = { dx, dy };
        if (previous[seatId]?.dx !== dx || previous[seatId]?.dy !== dy) changed = true;
      }
      if (!changed && Object.keys(next).length === Object.keys(previous).length) {
        return previous;
      }
      return next;
    });
  }, []);

  const ringGeometry = useMemo(
    () => orderedSeats.map((_, index) => {
      const geometry = seatGeometry(
        index,
        orderedSeats.length,
        radiiForTable(tableSize, viewport ?? undefined),
      );
      return {
        left: `${geometry.x}%`,
        top: `${geometry.y}%`,
        "--seat-near": geometry.depth.toFixed(3),
        // Depth order for the figure; the plate derives a much higher one from
        // it so no nameplate is ever hidden behind a neighbour's shoulder.
        "--seat-z": seatZ(geometry.depth),
        "--seat-dx": geometry.towardPot.x.toFixed(3),
        "--seat-dy": geometry.towardPot.y.toFixed(3),
        "--seat-out-x": (-geometry.towardPot.x).toFixed(3),
        "--seat-out-y": (-geometry.towardPot.y).toFixed(3),
      } as React.CSSProperties;
    }),
    [orderedSeats, tableSize, viewport],
  );

  /* Null until the camera's first fit, which is why seats fall back to the ellipse: a seat at (0, 0) for
     one frame is a visible jump. */
  const isRacetrack = activeRenderer === "racetrack_2d5";
  const [racetrackLayout, setRacetrackLayout] = useState<RacetrackLayout | null>(null);
  const onRacetrackLayout = useCallback((layout: RacetrackLayout) => {
    setRacetrackLayout(layout);
  }, []);

  const racetrackArtBySeat = useMemo(() => {
    const map = new Map<string, { src: string; mirror: boolean; box: SeatArtBox }>();
    if (!isRacetrack || !racetrackLayout) return map;
    orderedSeats.forEach((seat, index) => {
      if (seat.isMine) return;
      const placed = racetrackLayout.seats[index];
      if (!placed) return;
      const character = seatArtCharacter(seat.avatarCosmetic);
      if (!character) return;
      // placed.slot is a six-max ring position (0-5) however many seats the table has.
      const offset = seatAngleDeg(placed.slot, SEAT_COUNT) - DEALER_ANGLE_DEG;
      const pick = pickSeatArt(character, offset);
      const slot = seatArtSlotFor(placed.slot, isDesktopViewport);
      const box = seatArtBox(placed, placed.hands, pick.aspect, pick.mirror, slot);
      if (!box) return;
      map.set(seat.id, { src: pick.src, mirror: pick.mirror, box });
    });
    return map;
  }, [isRacetrack, racetrackLayout, orderedSeats, isDesktopViewport]);

  const seatStyles = useMemo(() => {
    if (!isRacetrack || !racetrackLayout) return ringGeometry;
    return orderedSeats.map((seat, index) => {
      const placed = racetrackLayout.seats[index];
      if (!placed) return ringGeometry[index];
      const artBox = racetrackArtBySeat.get(seat.id)?.box;
      return {
        "--seat-x": `${placed.x.toFixed(1)}px`,
        "--seat-y": `${placed.y.toFixed(1)}px`,
        "--seat-art-dx": `${(artBox ? artBox.left + artBox.width / 2 - placed.x : 0).toFixed(1)}px`,
        "--seat-art-crown-dy": `${(artBox ? artBox.top - placed.y : 0).toFixed(1)}px`,
        "--seat-art-hands-dy": `${(artBox ? artBox.top + artBox.height - placed.y : 0).toFixed(1)}px`,
        "--seat-art-w": `${(artBox ? artBox.width : 0).toFixed(1)}px`,
        "--seat-art-h": `${(artBox ? artBox.height : 0).toFixed(1)}px`,
        "--seat-width": `${Math.round(Math.min(RACETRACK_SEAT_MAX_PX, Math.max(RACETRACK_SEAT_MIN_PX, placed.shoulderPx)))}px`,
        "--seat-near": placed.near.toFixed(3),
        "--seat-z": seatZ(placed.near),
        "--seat-dx": placed.toward.x.toFixed(3),
        "--seat-dy": placed.toward.y.toFixed(3),
        "--seat-out-x": (-placed.toward.x).toFixed(3),
        "--seat-out-y": (-placed.toward.y).toFixed(3),
        // `.table-bet` is positioned from the seat's own box, so this is a delta from the projected crown.
        "--bet-dx-px": `${(placed.bet.x - placed.x).toFixed(1)}px`,
        "--bet-dy-px": `${(placed.bet.y - placed.y).toFixed(1)}px`,
        // The same position relative to the stage, for `.seat-mine`, whose box is not on the projection.
        "--bet-x-rel-px": `${(placed.bet.x - racetrackLayout.width / 2).toFixed(1)}px`,
        "--bet-y-rel-px": `${(placed.bet.y - racetrackLayout.height).toFixed(1)}px`,
      } as React.CSSProperties;
    });
  }, [isRacetrack, racetrackLayout, orderedSeats, ringGeometry, racetrackArtBySeat]);

  const seatOrderKey = orderedSeats.map((seat) => seat.id).join(",");
  const measureTableVectors = useCallback(() => {
    measureDealVectors();
    measureDealer();
  }, [measureDealVectors, measureDealer]);
  useEffect(() => {
    measureTableVectors();
  }, [measureTableVectors, seatOrderKey, historyOpen]);
  useEffect(() => {
    const wrap = tableWrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => measureTableVectors());
    observer.observe(wrap);
    window.addEventListener("orientationchange", measureTableVectors);
    return () => {
      observer.disconnect();
      window.removeEventListener("orientationchange", measureTableVectors);
    };
  }, [measureTableVectors]);

  // Compare against an empty baseline when the hand or street changes, so a street reset is not read as a bet but
  // a posted blind is.
  const streetBetsRef = useRef<{ handNumber: number; street: string; bets: Record<string, number> } | null>(null);
  const [chipFlights, setChipFlights] = useState<
    Array<{ id: string; seatId: string; amount: number; kind: ChipMoveKind }>
  >([]);
  useEffect(() => {
    if (connectionState !== "connected") {
      streetBetsRef.current = null;
    }
  }, [connectionState]);
  useEffect(() => {
    const prev = streetBetsRef.current;
    const sameStreet = prev !== null && prev.handNumber === game.handNumber && prev.street === game.street;
    const baseline = sameStreet ? prev!.bets : {};
    if (prev !== null) {
      const previousHighBet = game.seats.reduce(
        (high, seat) => Math.max(high, baseline[seat.id] ?? 0),
        0,
      );
      const arrivals = game.seats
        .filter((seat) => seat.streetBet > (baseline[seat.id] ?? 0))
        .map((seat) => ({
          id: `${game.handNumber}-${game.street}-${seat.id}-${seat.streetBet}`,
          seatId: seat.id,
          amount: seat.streetBet - (baseline[seat.id] ?? 0),
          kind: betFlightKind({
            allIn: seat.status === "all-in",
            previousHighBet,
            streetBet: seat.streetBet,
          }),
        }));
      if (arrivals.length) {
        setChipFlights((current) => [...current, ...arrivals]);
      }
    }
    streetBetsRef.current = {
      handNumber: game.handNumber,
      street: game.street,
      bets: Object.fromEntries(game.seats.map((seat) => [seat.id, seat.streetBet])),
    };
  }, [game.seats, game.handNumber, game.street]);
  useEffect(() => {
    if (chipFlights.length === 0) return;
    const timer = window.setTimeout(() => setChipFlights([]), 900);
    return () => window.clearTimeout(timer);
  }, [chipFlights]);

  /** False until the scene has a drawing context; until then the DOM felt and rail keep painting themselves. */
  const [canvas2DMounted, setCanvas2DMounted] = useState(false);
  const sceneReady = canvas2DMounted;

  const slotOf = useMemo(() => {
    const slots = new Map<string, number>();
    orderedSeats.forEach((seat, index) => slots.set(seat.id, seatSlots[index]));
    return slots;
  }, [orderedSeats, seatSlots]);
  const betFlights = useMemo<BetFlight[]>(
    () => chipFlights
      .map((flight) => ({
        id: flight.id,
        slot: slotOf.get(flight.seatId) ?? -1,
        amount: flight.amount,
        kind: flight.kind,
      }))
      .filter((flight) => flight.slot >= 0),
    [chipFlights, slotOf],
  );
  const sceneStreetBets = useMemo(
    () => orderedSeats
      .map((seat) => ({ slot: slotOf.get(seat.id) ?? -1, amount: seat.streetBet }))
      .filter((bet) => bet.slot >= 0 && bet.amount > 0),
    [orderedSeats, slotOf],
  );
  const centerPotAmount = useMemo(
    () => Math.max(0, game.pot - orderedSeats.reduce((sum, seat) => sum + seat.streetBet, 0)),
    [game.pot, orderedSeats],
  );
  const potMoundClearancePx = racetrackLayout?.pot.moundHeightPx ?? 0;
  const sceneWinners = useMemo(
    () => (showFunnel
      ? game.winners
        .map((winner) => ({ slot: slotOf.get(winner.seatId) ?? -1, amount: winner.amount }))
        .filter((winner) => winner.slot >= 0)
      : []),
    [showFunnel, game.winners, slotOf],
  );

  const foldStatusRef = useRef<Record<string, boolean> | null>(null);
  const [muckDrifts, setMuckDrifts] = useState<
    Array<{ id: string; seatId: string; cards: Array<Card | null>; isMine: boolean }>
  >([]);
  useEffect(() => {
    if (connectionState !== "connected") {
      foldStatusRef.current = null;
    }
  }, [connectionState]);
  useEffect(() => {
    const prev = foldStatusRef.current;
    if (prev !== null) {
      const newlyFolded = game.seats.filter((seat) => seat.status === "folded" && !prev[seat.id]);
      if (newlyFolded.length) {
        setMuckDrifts((current) => [
          ...current,
          ...newlyFolded.map((seat) => ({
            id: `${game.handNumber}-${seat.id}-muck`,
            seatId: seat.id,
            cards: seat.holeCards,
            isMine: seat.isMine,
          })),
        ]);
      }
    }
    foldStatusRef.current = Object.fromEntries(game.seats.map((seat) => [seat.id, seat.status === "folded"]));
  }, [game.seats, game.handNumber]);
  const removeMuckDrift = useCallback((id: string) => {
    setMuckDrifts((current) => current.filter((drift) => drift.id !== id));
  }, []);

  const [timeoutFlash, setTimeoutFlash] = useState<string | null>(null);
  const [lastSeenLogId, setLastSeenLogId] = useState<string | null>(null);
  const latestLogId = game.log[0]?.id ?? null;
  if (latestLogId !== lastSeenLogId) {
    const previouslyObserved = lastSeenLogId !== null;
    setLastSeenLogId(latestLogId);
    const entry = game.log[0];
    const mySeat = game.seats.find((seat) => seat.isMine);
    if (previouslyObserved && entry && mySeat && entry.text.startsWith(`${mySeat.name} ran out of time`)) {
      const auto = mySeat.lastAction === "Timed out · Check"
        ? "you checked automatically"
        : "you folded automatically";
      const remaining = MAX_MISSED_TURNS - mySeat.missedTurns;
      setTimeoutFlash(
        remaining <= 0
          ? "You’ve been away too long — your seat goes back to the table."
          : `Time’s up — ${auto}. ${remaining} more and you lose the seat.`,
      );
    }
  }
  useEffect(() => {
    if (!timeoutFlash) return;
    const timer = window.setTimeout(() => setTimeoutFlash(null), 4000);
    return () => window.clearTimeout(timer);
  }, [timeoutFlash]);

  const { copiedValue: copiedRoomCode, copy: copyToClipboard } = useClipboardCopy();
  const roomCodeCopied = game.roomCode !== null && copiedRoomCode === game.roomCode;
  const copyRoomCode = useCallback(() => {
    if (game.roomCode) void copyToClipboard(game.roomCode);
  }, [game.roomCode, copyToClipboard]);

  const hidePurchases = useHidePurchases();
  const menuItems = useMemo((): MenuItem[] => {
    const items: MenuItem[] = [
      {
        kind: "action",
        label: soundEnabled ? "Mute sound" : "Enable sound",
        onSelect: onToggleSound,
        icon: soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />,
      },
      {
        kind: "action",
        label: betStyleLabel(betStyle),
        onSelect: onCycleBetStyle,
        icon: <Sparkles size={15} />,
      },
      {
        kind: "action",
        label: stackInBigBlinds ? "Show stack in chips" : "Show stack in big blinds",
        onSelect: onToggleStackInBigBlinds,
        icon: <Divide size={15} />,
      },
      {
        kind: "action",
        label: "Hand history",
        onSelect: () => setHistoryOpen(true),
        icon: <History size={15} />,
      },
      { kind: "link", label: "How to Play", href: "/how-to-play", icon: <HelpCircle size={15} /> },
    ];
    if (game.isPrivate && game.roomCode) {
      items.push({
        kind: "action",
        label: roomCodeCopied ? "Room code copied" : `Room code · ${game.roomCode}`,
        onSelect: () => void copyRoomCode(),
        icon: <Copy size={15} />,
      });
    }
    // Registered only: a request is addressed to a profile id, and a guest's dies with their cookie.
    if (game.isSeated && profile?.isRegistered) {
      items.push({
        kind: "action",
        label: "Friends",
        onSelect: () => setFriendsOpen(true),
        icon: <UserPlus size={15} />,
      });
    }
    items.push(
      { kind: "separator" },
      { kind: "link", label: "Collection", href: "/collection", icon: <Layers size={15} /> },
      ...(hidePurchases ? [] : [{ kind: "link" as const, label: "Buy Gold", href: `/store/gold?table=${game.id}`, icon: <Coins size={15} /> }]),
      { kind: "link", label: "Leaderboard", href: "/leaderboard", icon: <Trophy size={15} /> },
      { kind: "separator" },
    );
    if (profile) {
      items.push({ kind: "action", label: "Edit profile", onSelect: onCustomize, icon: <Settings2 size={15} /> });
    }
    items.push(
      profile?.isRegistered
        ? { kind: "action", label: "Sign out", onSelect: onSignOut, icon: <LogOut size={15} /> }
        : { kind: "action", label: "Sign in", onSelect: onSignIn, icon: <LogIn size={15} /> },
    );
    if (game.isSeated) {
      items.push({
        kind: "action",
        label: "Give up seat",
        onSelect: () => requestLeave(onLeaveSeat),
        icon: <DoorOpen size={15} />,
        tone: "danger",
      });
    }
    return items;
  }, [
    soundEnabled, onToggleSound, betStyle, onCycleBetStyle,
    stackInBigBlinds, onToggleStackInBigBlinds,
    game.isPrivate, game.roomCode,
    game.id, game.isSeated, roomCodeCopied, copyRoomCode, profile, onCustomize, onSignIn,
    onSignOut, onLeaveSeat, requestLeave, hidePurchases,
  ]);

  if (!landscape) {
    return (
      <main className="game-shell orientation-gate-shell">
        <div className="orientation-gate" role="status" aria-live="polite">
          <span className="orientation-gate-mark"><StackChipsMark size={44} /></span>
          <h1>Turn your phone sideways</h1>
          <p>StackChips tables are available in landscape mode.</p>
          <small>Rotate your device to continue playing.</small>
        </div>
      </main>
    );
  }

  return (
    <main className="game-shell">
      <header className="game-header">
        <button className="wordmark wordmark-mark-only" onClick={() => { tapSound(); requestLeave(onLeave); }} aria-label="Leave table">
          <span className="wordmark-mark"><StackChipsMark size={32} /></span>
        </button>
        {tightLandscape && (
          <ul className="table-feed game-header-feed" aria-live="polite">
            {game.log.slice(0, 3).map((entry) => (
              <li key={entry.id} className={`table-feed-${entry.kind}`}>{entry.text}</li>
            ))}
          </ul>
        )}
        <div className="game-header-actions">
          <button className="leave-button" onClick={() => { tapSound(); requestLeave(onLeave); }}>Leave table</button>
          <DonateButton gameId={game.id} />
          <Menu
            label="Open player menu"
            trigger={
              profile
                ? <ProfileAvatar profile={{ ...profile, avatarCosmetic: profile.equipped.avatar2d }} />
                : <span className="app-menu-fallback"><Settings2 size={16} /></span>
            }
            items={menuItems}
          />
        </div>
      </header>

      <section className="game-content">
        <div
          className={clsx(
            "table-area",
            sceneReady && "scene-lit",
            sceneReady && isRacetrack && "scene-room-racetrack",
          )}
        >
          <RacetrackScene
            seats={orderedSeats}
            slots={seatSlots}
            pot={game.pot}
            bigBlind={game.bigBlind}
            streetBets={sceneStreetBets}
            street={game.street}
            paying={showFunnel}
            winners={sceneWinners}
            handNumber={game.handNumber}
            betFlights={betFlights}
            betStyle={betStyle}
            onReady={setCanvas2DMounted}
            onLayout={onRacetrackLayout}
            foregroundHostRef={racetrackForegroundRef}
          />
          <TableLoadingSplash active={!sceneReady} />
          {mySeat && (
            <LocalPlayerHud
              name={mySeat.name}
              stack={mySeat.stack}
              bigBlind={game.bigBlind}
              stackInBigBlinds={stackInBigBlinds}
              profile={profile}
              handLabel={mySeat.handLabel}
              onSendReaction={onSendReaction}
              reactionCooldown={reactionCooldown}
              activeReaction={reactions[mySeat.id]?.reactionId ?? null}
            />
          )}
          <div className="table-hud">
            <div className="table-hud-left">
              {!tightLandscape && (
                <ul className="table-feed" aria-live="polite">
                  {game.log.slice(0, 3).map((entry) => (
                    <li key={entry.id} className={`table-feed-${entry.kind}`}>{entry.text}</li>
                  ))}
                </ul>
              )}
              {game.isSeated && !isRacetrack && (
                <ReactionButton onSend={onSendReaction} disabled={reactionCooldown} />
              )}
            </div>
            {showFunnel && (
              <div className="hand-result" key={game.handNumber} role="status" aria-live="polite">
                {game.winners.map((winner) => (
                  <span className="hand-result-line" key={winner.seatId}>
                    <b>{winner.name}</b>
                    <span className="hand-result-amount">+{winner.amount.toLocaleString()}</span>
                    <i>{winner.hand}</i>
                  </span>
                ))}
                {myShowdownLoss && (
                  <span className="hand-result-line hand-result-mine">
                    <b>You had</b>
                    <i>{myShowdownLoss}</i>
                  </span>
                )}
              </div>
            )}
            <span
              className="blind-structure"
              title={`Small Blind ${game.smallBlind.toLocaleString()} · Big Blind ${game.bigBlind.toLocaleString()}`}
            >
              <b>SB</b> {game.smallBlind.toLocaleString()}
              <i aria-hidden="true">/</i>
              <b>BB</b> {game.bigBlind.toLocaleString()}
            </span>
          </div>
          {isRacetrack && racetrackLayout && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="racetrack-dealer"
                src={DEALER_ART_SRC}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={dealerStyle(racetrackLayout.dealer)}
              />
              {(() => {
                const box = dealerSlotBox(racetrackLayout.dealer);
                const height = box.width * (DEALER_BOX.height / DEALER_BOX.width);
                const labelOffset = Math.max(32, height * 0.15);
                const topPosition = Math.max(4, box.top - labelOffset);
                return (
                  <div
                    className="dealer-label"
                    style={{
                      left: `${box.left + box.width / 2}px`,
                      top: `${topPosition}px`,
                    } as React.CSSProperties}
                    aria-hidden="true"
                  >
                    Dealer
                  </div>
                );
              })()}
            </>
          )}
          <div
            className="poker-table-wrap"
            ref={tableWrapRef}
            style={{
              "--seat-width": `${seatWidthFor(tableSize, orderedSeats.length)}px`,
              ...(isRacetrack && racetrackLayout
                ? {
                  "--board-x": `${racetrackLayout.board.x.toFixed(1)}px`,
                  "--board-y": `${racetrackLayout.board.y.toFixed(1)}px`,
                  "--board-card-width": `${Math.round(clampBoardCardWidth(
                    racetrackLayout.board.cardWidthPx,
                    racetrackLayout.board,
                    racetrackLayout.pot,
                    {
                      min: RACETRACK_BOARD_CARD_MIN_PX,
                      max: RACETRACK_BOARD_CARD_MAX_PX,
                      revealGapFraction: BOARD_CARD_REVEAL_GAP_FRACTION,
                      flopOverlapFraction: BOARD_CARD_FLOP_OVERLAP_FRACTION,
                    },
                  ))}px`,
                  // Mirrored into CSS so the gap rules in 42-racetrack-table.css use the numbers this clamp used.
                  "--board-card-reveal-gap-fraction": BOARD_CARD_REVEAL_GAP_FRACTION,
                  "--board-card-flop-overlap-fraction": BOARD_CARD_FLOP_OVERLAP_FRACTION,
                  "--pot-x": `${racetrackLayout.pot.x.toFixed(1)}px`,
                  "--pot-y": `${racetrackLayout.pot.y.toFixed(1)}px`,
                  // Measured from .board-stack's centre, the only point its transform exposes.
                  "--pot-y-delta-px": `${(racetrackLayout.pot.y - racetrackLayout.board.y).toFixed(1)}px`,
                  "--pot-mound-clearance-px": `${potMoundClearancePx.toFixed(1)}px`,
                }
                : {}),
            } as React.CSSProperties}
          >
            <div className="racetrack-chip-foreground" ref={racetrackForegroundRef} aria-hidden="true" />
            <div className="poker-rail">
              <div className="poker-felt">
                {/* Empty but load-bearing: folded cards drift to it, hole cards are dealt from it, and an
                   e2e test pins its 45x35 box. */}
                <div className="pot-anchor" ref={potRef} aria-hidden="true" />
                <div className="board-stack" data-tour="chip-stack">
                  {centerPotAmount > 0 && (
                    <div className="center-pot-amount" aria-hidden="true">
                      <span>Pot</span>
                      <strong>${centerPotAmount.toLocaleString()}</strong>
                    </div>
                  )}
                  <div className="community-cards">
                    {[0, 1, 2, 3, 4].map((index) => (
                      <span
                        className={clsx(
                          "community-card-shell",
                          game.community[index] && "community-card-revealed",
                          winningKeys && (isWinningCard(winningKeys, game.community[index])
                            ? "community-card-winning"
                            : "community-card-spent"),
                        )}
                        key={`${game.handNumber}-${index}`}
                        style={{
                          "--community-delay": `${index < 3 ? index * 110 : 0}ms`,
                        } as React.CSSProperties}
                      >
                        {game.community[index]
                          ? (
                            <span className="community-card-flipper">
                              <span className="community-card-backface" aria-hidden="true">
                                <PlayingCard card={null} back={myCardBack} />
                              </span>
                              <span className="community-card-face">
                                <PlayingCard card={game.community[index]} />
                              </span>
                            </span>
                          )
                          : <PlayingCard card={null} ghost />}
                      </span>
                    ))}
                  </div>
                  {isRacetrack && (
                    <div className="board-caption" aria-hidden="true">
                      <span className="board-caption-street">{game.street}</span>
                      <span className="board-caption-blinds">
                        <b>SB</b> {game.smallBlind.toLocaleString()}
                        <i>/</i>
                        <b>BB</b> {game.bigBlind.toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>
                {!isRacetrack && <span className="street-label">{game.street}</span>}
              </div>
            </div>
            {dealerSeatId && (
              <div
                className={clsx(
                  "dealer-puck",
                  dealerVector && "dealer-puck-visible",
                  dealerAnimated && "dealer-puck-animated",
                )}
                style={{
                  "--puck-dx": `${dealerVector?.dx ?? 0}px`,
                  "--puck-dy": `${dealerVector?.dy ?? 0}px`,
                } as React.CSSProperties}
                aria-hidden="true"
              >
                <span>D</span>
              </div>
            )}
            {muckDrifts.map((drift) => (
              <MuckDrift
                key={drift.id}
                id={drift.id}
                seatId={drift.seatId}
                cards={drift.cards}
                isMine={drift.isMine}
                tableWrapRef={tableWrapRef}
                potRef={potRef}
                seatRefs={seatRefs}
                onDone={removeMuckDrift}
              />
            ))}
            {orderedSeats.map((seat, index) => (
              <PlayerSeat
                key={seat.id}
                seat={seat}
                placement={isRacetrack ? "seat-racetrack" : "seat-ring"}
                seatStyle={seatStyles[index]}
                isFarLeftSeat={isRacetrack && seatSlots[index] === 1}
                racetrackArt={racetrackArtBySeat.get(seat.id) ?? null}
                dealSlot={index}
                dealSeatCount={orderedSeats.length}
                dealVector={dealVectors[seat.id] ?? null}
                winningKeys={winningKeys}
                handNumber={game.handNumber}
                smallBlind={game.smallBlind}
                bigBlind={game.bigBlind}
                stackInBigBlinds={stackInBigBlinds}
                turnStartedAt={game.turnStartedAt}
                turnDeadlineAt={game.turnDeadlineAt}
                winAmount={showFunnel ? game.winners.find((winner) => winner.seatId === seat.id)?.amount : undefined}
                elementRef={(el) => { seatRefs.current[seat.id] = el; }}
                reaction={reactions[seat.id] ?? null}
              />
            ))}
          </div>
        </div>

        <div className="action-layer" ref={actionLayerRef}>
          {error && <div className="table-toast"><X size={15} /> {error}</div>}
          {!error && timeoutFlash && (
            <div className="timeout-toast"><TimerReset size={14} /> {timeoutFlash}</div>
          )}
          <ActionBar
            game={game}
            pending={pending || connectionState !== "connected"}
            onAction={onAction}
            onLeave={onLeave}
            profile={profile}
            onClaimBackstop={onClaimBackstop}
            armedPreAction={armedPreAction}
            onArmPreAction={onArmPreAction}
          />
        </div>
      </section>

      {connectionState !== "connected" && (
        <div className="connection-overlay" role="status" aria-live="assertive">
          <span className="waiting-dot" />
          <strong>
            {connectionState === "offline"
              ? "You’re offline — gameplay is paused"
              : "Reconnecting to the table…"}
          </strong>
          <small>Your controls will unlock after the latest server state arrives.</small>
        </div>
      )}

      {historyOpen && (
        <HandHistoryDrawer log={game.log} handNumber={game.handNumber} onClose={closeHistory} />
      )}

      {friendsOpen && (
        <FriendsDrawer
          inviteGameId={game.isPrivate && game.roomCode ? game.id : undefined}
          tableSeats={game.seats}
          onClose={() => setFriendsOpen(false)}
        />
      )}

      {pendingLeave && (
        <LeaveGameConfirmModal
          body={
            game.tournament
              ? `Leaving now forfeits your seat${
                game.tournament.format === "heads_up" ? " and the match" : ""
              } — there's no cashing out mid-tournament.`
              : `You have ${committedThisHand.toLocaleString()} chips already in this hand's pot. Leaving now cashes out your remaining stack, but those chips stay in the pot — you won't get them back.`
          }
          onCancel={() => setPendingLeave(null)}
          onConfirm={() => {
            const action = pendingLeave;
            setPendingLeave(null);
            action();
          }}
        />
      )}
    </main>
  );
}
