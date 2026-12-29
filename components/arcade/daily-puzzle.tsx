"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";
import { ArrowLeft, CalendarClock, Coins, HelpCircle } from "lucide-react";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { HowToPlayModal } from "@/components/arcade/how-to-play-modal";
import { NextPuzzleCountdown } from "@/components/arcade/next-puzzle-countdown";
import { ShareResultButton } from "@/components/arcade/share-result-button";
import { WagerPicker, goldLabel, goldOf, wagerLine, type PressureRules } from "@/components/arcade/solo-ui";
import { StakePressureNote } from "@/components/arcade/stake-pressure-note";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { useFlash } from "@/components/arcade/use-solo-attempt";
import { WinCelebration } from "@/components/celebration/win-celebration";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import { useAppShell } from "@/components/shell/app-shell";
import { anteUpResultLine } from "@/lib/arcade/ante-up-result";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { puzzleShareTitle } from "@/lib/arcade/puzzles/share";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import type { PlayerProfile } from "@/lib/profile/types";

interface DailyRound {
  day: string;
  version: number;
  status: string;
  puzzleNumber: number;
  wager: number;
  payout: number;
}

interface DailyResponse<R> {
  round: R | null;
  profile: PlayerProfile;
  day: string;
  puzzleNumber: number;
  msUntilNextPuzzle: number;
  error?: string;
  reason?: string;
}

type DailyGame = "connections" | "word-stack";

/** One shared puzzle a day. With `day` set it is a missed one from the archive, played for free. */
export function useDailyPuzzle<R extends DailyRound>(game: DailyGame, day: string | undefined) {
  useArcadeSound({ gameSounds: true });
  const api = `/api/arcade/${game}`;
  const { profile, setProfile, setImmersive } = useAppShell();
  const [round, setRound] = useState<R | null>(null);
  const [meta, setMeta] = useState<{ day: string; puzzleNumber: number; nextPuzzleAt: number } | null>(null);
  const [notice, flash] = useFlash<string | null>(null, 1800);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setImmersive(Boolean(round));
  }, [round, setImmersive]);

  const applyMeta = useCallback((data: Partial<DailyResponse<R>>) => {
    if (data.profile) setProfile(data.profile);
    if (data.day) {
      setMeta({
        day: data.day,
        puzzleNumber: data.puzzleNumber ?? 0,
        nextPuzzleAt: Date.now() + (data.msUntilNextPuzzle ?? 0),
      });
    }
  }, [setProfile]);

  const send = async (url: string, body: object): Promise<{ ok: boolean; rolledOver: boolean; round: R | null }> => {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as Partial<DailyResponse<R>>;
      applyMeta(data);
      const rolledOver = data.reason === "rolled-over";
      if (rolledOver) setRound(null);
      else if (response.ok || data.round !== undefined) setRound(data.round ?? null);
      if (!response.ok) flash(data.error ?? "That did not go through.");
      return { ok: response.ok, rolledOver, round: data.round ?? null };
    } catch {
      flash("Could not reach the puzzle. Check your connection.");
      return { ok: false, rolledOver: false, round: null };
    } finally {
      setBusy(false);
      setLoaded(true);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(day ? `${api}?day=${day}` : api, { cache: "no-store" });
        const data = (await response.json().catch(() => ({}))) as Partial<DailyResponse<R>>;
        if (cancelled) return;
        applyMeta(data);
        setRound(data.round ?? null);
      } catch {
        if (!cancelled) flash("Could not reach the puzzle. Check your connection.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, applyMeta, day, flash]);

  const finished = round !== null && round.status !== "active";
  return {
    game, round, meta, profile, notice, flash, busy, loaded, finished,
    isArchive: day !== undefined,
    playable: round !== null && !finished && !busy,
    start: (wager: number) => void send(api, { wager: day ? 0 : wager, ...(day ? { day } : {}) }),
    /** One guess against the round on screen. */
    act: (body: object) => send(`${api}/actions`, { day: round?.day, version: round?.version, ...body }),
  };
}

type Daily = ReturnType<typeof useDailyPuzzle<DailyRound>>;

function DailyLobby({ daily, noun, staked, rules }: { daily: Daily; noun: string; staked: string; rules: PressureRules }) {
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const { busy } = daily;
  const canAfford = goldOf(daily.profile) >= wager;

  if (daily.isArchive) {
    return (
      <section className="puzzle-summary">
        <p className="puzzle-verdict">Play this missed puzzle for free.</p>
        <button type="button" className="puzzle-share-button" disabled={busy} onClick={() => { selectSound(); daily.start(0); }}>
          {busy ? "Dealing…" : "Play"}
        </button>
      </section>
    );
  }
  return (
    <section className="puzzle-summary ante-lobby-card">
      <p className="puzzle-verdict">Play today&apos;s shared {noun} free, or wager Gold on one dealt only to you.</p>
      <WagerPicker wager={wager} onWager={setWager} />
      <p className="puzzle-verdict">{wagerLine(wager, "Free daily play — no Gold at stake.", staked)}</p>
      <StakePressureNote wager={wager} rules={rules} />
      <button
        type="button"
        className="puzzle-share-button"
        disabled={busy || (wager > 0 && (wager < MIN_ANTE_UP_WAGER || !canAfford))}
        onClick={() => { selectSound(); daily.start(wager); }}
      >
        <Coins size={15} aria-hidden="true" />
        {busy ? "Dealing…" : !canAfford ? "Not enough Gold" : wager === 0 ? "Play free" : "Ante up"}
      </button>
      {!canAfford && <GoldShortfallHint needed={wager} compact />}
    </section>
  );
}

export function DailyPuzzle({
  daily, onExit, title, tagline, progress, leaveMessage, helpTitle, help, noun, staked, rules, verdict, shareText, children,
}: {
  daily: Daily;
  onExit?: () => void;
  title: ReactNode;
  tagline: string;
  /** Under the player's name while a round is open. */
  progress: string;
  leaveMessage: string;
  helpTitle: string;
  help: ReactNode;
  noun: string;
  staked: string;
  rules: PressureRules;
  /** The line over a finished round. */
  verdict: ReactNode;
  shareText: string | null;
  children: ReactNode;
}) {
  const [showHelp, setShowHelp] = useState(false);
  const { game, round, meta, profile, notice, loaded, finished, isArchive } = daily;
  const result = anteUpResultLine(round?.wager ?? 0, round?.payout ?? 0);
  return (
    <main className="arcade-page puzzle-shell">
      <header className="arcade-page-header">
        <div className="arcade-page-header-copy">
          <div className="arcade-page-back-row">
            {isArchive ? (
              <button type="button" className="puzzle-archive-back" onClick={() => { tapSound(); onExit?.(); }}>
                <ArrowLeft size={13} aria-hidden="true" /> Archive
              </button>
            ) : (
              <>
                <FloorBackLink confirmLeave={!finished && (round?.wager ?? 0) > 0} confirmMessage={leaveMessage} />
                <Link href={`/games/${game}/archive`} className="htp-trigger" onClick={() => tapSound()}>
                  <CalendarClock size={13} aria-hidden="true" /> Archive
                </Link>
              </>
            )}
            <button type="button" className="htp-trigger" onClick={() => { tapSound(); setShowHelp(true); }}>
              <HelpCircle size={13} aria-hidden="true" /> How to play
            </button>
          </div>
          <h1>{title}</h1>
          <p>{meta ? `Puzzle #${meta.puzzleNumber} · ${isArchive ? meta.day : tagline}` : "Loading…"}</p>
        </div>
        {profile && (
          <div className="puzzle-player">
            <span className="gold-balance">
              <Coins size={13} aria-hidden="true" />
              <strong>{goldLabel(profile)}</strong>
            </span>
            <ProfileAvatar profile={{ ...profile, avatarCosmetic: profile.equipped.avatar2d }} />
            <span className="arcade-page-hand-who">
              <span className="arcade-page-hand-label">{profile.displayName}</span>
              <span className="arcade-page-hand-caption">{round ? progress : "—"}</span>
            </span>
          </div>
        )}
      </header>

      {showHelp && <HowToPlayModal title={helpTitle} onClose={() => setShowHelp(false)}>{help}</HowToPlayModal>}

      <p className={clsx("puzzle-notice", notice && "puzzle-notice-on")} role="status" aria-live="polite">
        {notice}
      </p>

      {loaded && !round && <DailyLobby daily={daily} noun={noun} staked={staked} rules={rules} />}

      {children}

      {finished && round && (
        <section className="puzzle-summary">
          <WinCelebration active={round.status === "won" && result.profited} amount={result.net} />
          <p className="puzzle-verdict">{verdict}</p>
          {round.wager > 0 && <p className="puzzle-verdict"><strong>{result.label}</strong></p>}
          <pre className="puzzle-share-preview" aria-label="Your result">{shareText}</pre>
          {shareText && <ShareResultButton text={shareText} title={puzzleShareTitle(game, round.puzzleNumber)} />}
          {meta && <NextPuzzleCountdown deadline={meta.nextPuzzleAt} />}
        </section>
      )}

      {!loaded && <p className="puzzle-loading">Loading today’s puzzle…</p>}
    </main>
  );
}

export function dailyShareLink(game: DailyGame): string | undefined {
  return typeof window === "undefined" ? undefined : `${window.location.origin}/games/${game}`;
}
