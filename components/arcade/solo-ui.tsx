"use client";

import { useState, type ReactNode } from "react";
import clsx from "clsx";
import { Coins, HelpCircle, Lock } from "lucide-react";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { HowToPlayModal } from "@/components/arcade/how-to-play-modal";
import { StakePressureNote } from "@/components/arcade/stake-pressure-note";
import type { Solo } from "@/components/arcade/use-solo-attempt";
import { WinCelebration } from "@/components/celebration/win-celebration";
import { StakePicker } from "@/components/pvp/stake-picker";
import { useAppShell } from "@/components/shell/app-shell";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import { anteUpResultLine } from "@/lib/arcade/ante-up-result";
import { MIN_ANTE_UP_WAGER, anteUpTierAllowed, tierLockedFrom, type AnteUpGame } from "@/lib/arcade/ante-up-stakes";
import { formatDuration } from "@/lib/arcade/puzzles/sudoku";
import type { StakePressure } from "@/lib/arcade/stake-pressure";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import type { PlayerProfile } from "@/lib/profile/types";

export type PressureRules = Partial<Record<Exclude<StakePressure, 0>, readonly string[]>>;

const TIERED_PICKS = [MIN_ANTE_UP_WAGER, 1000, 5000, 25_000, 100_000, 500_000];
const PICKS = [MIN_ANTE_UP_WAGER, 1000, 5000, 10_000, 25_000];

export const FREE_PRACTICE = "Free practice — no payout on a win, but there's no fun in that.";

const LEAVE_BOARD =
  "Your wager is still in play on this board. Leaving won't give it up — come back to finish, or use Give Up to settle it now.";

export const goldOf = (profile: PlayerProfile | null): number =>
  profile?.unlimitedGold ? Infinity : profile?.goldBalance ?? 0;

export const goldLabel = (profile: PlayerProfile): string =>
  profile.unlimitedGold ? "Unlimited" : profile.goldBalance.toLocaleString();

export const capitalized = (id: string): string => id[0].toUpperCase() + id.slice(1);

/** "5 min" for whole minutes, "2:30" otherwise. */
export const clockLabel = (ms: number): string =>
  ms % 60_000 === 0 ? `${ms / 60_000} min` : formatDuration(ms);

/** The chosen wager. Until the player picks one it is the smallest they can afford, so an empty wallet starts on Free. */
export function useWager(): [number, (next: number) => void] {
  const { profile } = useAppShell();
  const [picked, setPicked] = useState<number | null>(null);
  const opening = profile && goldOf(profile) < MIN_ANTE_UP_WAGER ? 0 : MIN_ANTE_UP_WAGER;
  return [picked ?? opening, setPicked];
}

export function WagerPicker({ picks = PICKS, wager, onWager }: {
  picks?: readonly number[];
  wager: number;
  onWager: (next: number) => void;
}) {
  return (
    <StakePicker
      ariaLabel="Wager"
      picks={picks}
      value={wager}
      min={0}
      leading={{ label: "Free", value: 0 }}
      onChange={(next) => { selectSound(); onWager(next); }}
    />
  );
}

export function wagerLine(wager: number, free: string, staked: string): string {
  if (wager === 0) return free;
  return wager < MIN_ANTE_UP_WAGER ? `Wager at least ${MIN_ANTE_UP_WAGER.toLocaleString()} Gold, or play free.` : staked;
}

/** The page around a solo game: back link, wallet, help and the error banner. */
export function SoloShell({ solo, helpTitle, help, leaveMessage = LEAVE_BOARD, wallet, noGold = "—", playingClass, children }: {
  solo: Solo;
  helpTitle: string;
  help: ReactNode;
  leaveMessage?: string;
  /** Overrides the balance shown. */
  wallet?: string;
  noGold?: string;
  playingClass?: string;
  children: ReactNode;
}) {
  const [showHelp, setShowHelp] = useState(false);
  const { attempt, profile, error } = solo;
  return (
    <main className={clsx("duel-shell ante-shell", attempt && playingClass)}>
      <header className="floor-bar">
        <div className="floor-bar-left">
          <FloorBackLink confirmLeave={solo.active && (attempt?.wager ?? 0) > 0} confirmMessage={leaveMessage} />
          <button type="button" className="htp-trigger" onClick={() => { tapSound(); setShowHelp(true); }}>
            <HelpCircle size={13} aria-hidden="true" /> How to play
          </button>
        </div>
        <span className="gold-balance floor-wallet">
          <Coins size={13} aria-hidden="true" />
          <strong>{wallet ?? (profile ? goldLabel(profile) : noGold)}</strong>
        </span>
      </header>

      {showHelp && <HowToPlayModal title={helpTitle} onClose={() => setShowHelp(false)}>{help}</HowToPlayModal>}

      {error && (
        <div className="duel-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => solo.setError(null)} aria-label="Dismiss">×</button>
        </div>
      )}
      {children}
    </main>
  );
}

/** The tier buttons. A locked tier swaps its last line for the lock, or with `lockClass` adds one under it. */
export function TierPicker<T extends string>({ game, tiers, value, wager, onPick, label = "Difficulty", className, lockClass }: {
  game: AnteUpGame;
  tiers: readonly { id: T; label: string; lines: readonly ReactNode[] }[];
  value: T;
  wager: number;
  onPick: (tier: T) => void;
  label?: string;
  className?: string;
  lockClass?: string;
}) {
  return (
    <div className={clsx("ante-difficulties", className)} role="group" aria-label={label}>
      {tiers.map((tier) => {
        const locked = !anteUpTierAllowed(game, tier.id, wager);
        const lines = locked && !lockClass ? tier.lines.slice(0, -1) : tier.lines;
        return (
          <button
            key={tier.id}
            type="button"
            className={clsx("ante-difficulty", tier.id === value && "ante-difficulty-active")}
            aria-pressed={tier.id === value}
            disabled={locked}
            onClick={() => { selectSound(); onPick(tier.id); }}
          >
            <strong>{tier.label}</strong>
            {lines.map((line, index) => <span key={index}>{line}</span>)}
            {locked && (lockClass ? (
              <span className={lockClass}>Stakes under {tierLockedFrom(game, tier.id)}</span>
            ) : (
              <span className="ante-difficulty-lock">
                <Lock size={10} aria-hidden="true" /> Under {tierLockedFrom(game, tier.id)} stakes
              </span>
            ))}
          </button>
        );
      })}
    </div>
  );
}

/** The card before a game starts: heading, tiers, wager and the button that deals. */
export function SoloLobby({
  solo, title, blurb, tiers, wager, onWager, rules = {}, beforeVerdict, free, staked, afterVerdict,
  blocked = null, dealing = "Dealing…", onStart,
}: {
  solo: Solo;
  title: string;
  blurb: ReactNode;
  tiers?: ReactNode;
  wager: number;
  onWager: (next: number) => void;
  rules?: PressureRules;
  beforeVerdict?: ReactNode;
  /** The verdict line at no wager, and at a playable one. */
  free: string;
  staked: string;
  afterVerdict?: ReactNode;
  /** What the button says while the stake locks the chosen tier. */
  blocked?: string | null;
  dealing?: string;
  onStart: () => void;
}) {
  const { loaded, busy } = solo;
  const balance = goldOf(solo.profile);
  const canAfford = wager === 0 || (wager >= MIN_ANTE_UP_WAGER && balance >= wager);
  return (
    <section className="puzzle-summary ante-lobby-card">
      <div className="ante-lobby-heading">
        <h1>{title}</h1>
        <p>{blurb}</p>
      </div>
      {tiers}
      <WagerPicker picks={tiers ? TIERED_PICKS : PICKS} wager={wager} onWager={onWager} />
      <StakePressureNote wager={wager} rules={rules} />
      {beforeVerdict}
      <p className="puzzle-verdict">{wagerLine(wager, free, staked)}</p>
      {afterVerdict}
      <button
        type="button"
        className="puzzle-share-button"
        disabled={busy || !loaded || !canAfford || blocked !== null}
        onClick={() => { selectSound(); onStart(); }}
      >
        <Coins size={15} aria-hidden="true" />
        {!loaded ? "…" : blocked ?? (!canAfford ? "Not enough Gold" : busy ? dealing : wager === 0 ? "Play free" : "Ante up")}
      </button>
      {loaded && wager >= MIN_ANTE_UP_WAGER && balance < wager && <GoldShortfallHint needed={wager} compact />}
    </section>
  );
}

export function SoloPot({ wager, payout }: { wager: number; payout: number | null }) {
  return (
    <span className="duel-pot">
      <Coins size={12} aria-hidden="true" />
      <strong>{wager.toLocaleString()}</strong>
      {wager > 0 && payout !== null && <small>→ {payout.toLocaleString()}</small>}
    </span>
  );
}

export function GiveUp({ disabled, onClick, className, children = "Give up" }: {
  disabled: boolean;
  onClick: () => void;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={clsx("duel-controls", className)}>
      <button type="button" className="duel-resign" disabled={disabled} onClick={onClick}>{children}</button>
    </div>
  );
}

export function SoloResult({ round, won, lost, detail, className, picture, children, onPlayAgain }: {
  round: { status: string; wager: number; payout: number };
  /** Headlines. Running out of time has its own. */
  won: string;
  lost: string;
  detail: ReactNode;
  className?: string;
  picture?: ReactNode;
  children?: ReactNode;
  onPlayAgain: () => void;
}) {
  const result = anteUpResultLine(round.wager, round.payout);
  const cleared = round.status === "won";
  return (
    <div className={clsx("duel-result", className, cleared && "duel-result-won")}>
      <WinCelebration active={cleared && result.profited} amount={result.net} />
      {picture}
      <strong>{cleared ? won : round.status === "timed-out" ? "Time's up" : lost}</strong>
      <span>{detail}</span>
      {children}
      <span className="duel-result-gold">{result.label}</span>
      <button type="button" className="floor-play" onClick={onPlayAgain}>Play again</button>
    </div>
  );
}
