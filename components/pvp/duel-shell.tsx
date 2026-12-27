"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import clsx from "clsx";
import { Coins } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { useAppShell } from "@/components/shell/app-shell";
import { WinCelebration } from "@/components/celebration/win-celebration";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import type { SoundEffect } from "@/lib/audio/sound-effects";
import { MIN_DUEL_STAKE, type DuelSeat } from "@/lib/pvp/match-contract";
import { PVP_STATE_CHANGED, pvpChannelName } from "@/lib/pvp/duel-channel";
import { browserSupabase } from "@/lib/supabase/browser-client";
import type { PlayerProfile } from "@/lib/profile/types";
import { createRequestSequence } from "@/lib/ui/request-sequence";
import { StakePicker } from "./stake-picker";

const STAKE_QUICK_PICKS = [MIN_DUEL_STAKE, 1000, 5000, 10_000, 25_000] as const;

interface DuelPlayer {
  profileId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  accent: string;
}

interface DuelMatch<TSnapshot = unknown> {
  id: string;
  game: string;
  version: number;
  status: "active" | "settled";
  yourSeat: DuelSeat;
  players: [DuelPlayer, DuelPlayer];
  stake: number;
  pot: number;
  winnerSeat: DuelSeat | null;
  outcome: { winner: DuelSeat | null; reason: string } | null;
  state: TSnapshot;
}

interface DuelChallenge {
  id: string;
  game: string;
  challenger: DuelPlayer;
  opponentId: string | null;
  stake: number;
  expiresAt: string;
  mine: boolean;
}

/**
 * What a board receives. The shell stamps the version on each move. A board must disable its controls while
 * `busy`.
 */
export interface DuelBoardProps<TSnapshot = unknown> {
  state: TSnapshot;
  yourSeat: DuelSeat;
  status: "active" | "settled";
  busy: boolean;
  onMove: (move: unknown) => void;
}

/** Safety net for a realtime socket that went stale without reporting an error. */
const BACKUP_POLL_MS = 15_000;

const DEFAULT_RETRY_AFTER_SECONDS = 5;

interface LobbyResponse {
  match: DuelMatch | null;
  challenges: DuelChallenge[];
  profile: PlayerProfile;
  error?: string;
}

export function DuelShell<TSnapshot>({
  game,
  title,
  rules,
  Board,
}: {
  /** The registry key: "chess", "checkers", "trivia", "word-race". */
  game: string;
  title: string;
  rules: string;
  Board: ComponentType<DuelBoardProps<TSnapshot>>;
}) {
  const [match, setMatch] = useState<DuelMatch<TSnapshot> | null>(null);
  const [challenges, setChallenges] = useState<DuelChallenge[]>([]);
  const { profile, setProfile, setImmersive } = useAppShell();
  const [stake, setStake] = useState<number>(MIN_DUEL_STAKE);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challengeTarget, setChallengeTarget] = useState<string | null>(null);
  const [challengeName, setChallengeName] = useState<string | null>(null);

  useEffect(() => {
    setImmersive(Boolean(match));
  }, [match, setImmersive]);

  const [sequence] = useState(() => createRequestSequence<DuelMatch<TSnapshot>>());
  // The result card the player closed with Play again. The server keeps
  // listing a settled match for a short grace window, and it must not come back.
  const dismissedMatch = useRef<string | null>(null);
  const mounted = useRef(true);
  const pausedUntil = useRef(0);
  const play = useArcadeSound({ gameSounds: true });

  const applyResponse = useCallback((data: Partial<LobbyResponse>) => {
    if (data.profile) setProfile(data.profile);
    if (data.challenges) setChallenges(data.challenges);
    const next = (data.match as DuelMatch<TSnapshot> | null | undefined);
    if (next?.status === "settled" && next.id === dismissedMatch.current) return;
    if (data.match !== undefined && sequence.admit(next)) {
      setMatch((current) => {
        if (!next && current?.status === "settled") return current;
        return next ?? null;
      });
    }
  }, [sequence, setProfile]);

  const refresh = useCallback(async () => {
    const ticket = sequence.beginRead();
    if (!ticket) return;
    try {
      const response = await fetch(`/api/pvp/${game}`, { cache: "no-store" });
      if (response.status === 429) {
        const header = Number(response.headers.get("Retry-After"));
        const seconds = Number.isFinite(header) && header > 0 ? header : DEFAULT_RETRY_AFTER_SECONDS;
        pausedUntil.current = Date.now() + seconds * 1000;
        return;
      }
      const data = (await response.json()) as Partial<LobbyResponse>;
      if (!mounted.current || !sequence.acceptRead(ticket)) return;
      if (response.ok) applyResponse(data);
    } catch {
      // A dropped poll isn't worth a banner: the next one is two seconds
      // away, and the player is looking at a board that is still correct.
    } finally {
      if (mounted.current) setLoaded(true);
    }
  }, [game, applyResponse, sequence]);

  const send = useCallback(
    async (url: string, body: unknown) => {
      const done = sequence.beginWrite();
      setBusy(true);
      setError(null);
      let reread = false;
      try {
        const response = await fetch(url, {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = (await response.json()) as Partial<LobbyResponse> & {
          round?: DuelMatch<TSnapshot>;
        };
        if (!mounted.current) return;
        if (data.profile) setProfile(data.profile);
        if (!response.ok) {
          setError(data.error ?? "That did not go through.");
          if (data.round && sequence.admit(data.round)) setMatch(data.round);
          return;
        }
        if (data.match !== undefined) {
          const next = (data.match as DuelMatch<TSnapshot>) ?? null;
          if (sequence.admit(next)) setMatch(next);
        }
        if (data.challenges) setChallenges(data.challenges);
        reread = data.match === undefined && !data.challenges;
      } catch {
        if (mounted.current) setError("Could not reach the table. Check your connection.");
      } finally {
        done();
        if (mounted.current) setBusy(false);
      }
      if (reread && mounted.current) void refresh();
    },
    [refresh, sequence, setProfile],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      setChallengeTarget(params.get("challenge"));
      setChallengeName(params.get("name"));
      const suggested = Number(params.get("suggested"));
      if (Number.isFinite(suggested) && suggested >= MIN_DUEL_STAKE) setStake(suggested);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const first = window.setTimeout(() => void refresh(), 0);
    return () => {
      mounted.current = false;
      window.clearTimeout(first);
    };
  }, [refresh]);

  useEffect(() => {
    const supabase = browserSupabase();
    const profileId = profile?.id;
    if (!supabase || !profileId) return;

    const resyncOnReturn = () => {
      if (!document.hidden && Date.now() >= pausedUntil.current) void refresh();
    };
    document.addEventListener("visibilitychange", resyncOnReturn);

    let refreshRunning = false;
    let refreshQueued = false;
    const refreshLatest = () => {
      if (Date.now() < pausedUntil.current) return;
      if (refreshRunning) {
        refreshQueued = true;
        return;
      }
      refreshRunning = true;
      refreshQueued = false;
      void refresh().finally(() => {
        refreshRunning = false;
        if (refreshQueued) refreshLatest();
      });
    };

    let channel: RealtimeChannel | null = supabase
      .channel(pvpChannelName(profileId))
      .on("broadcast", { event: PVP_STATE_CHANGED }, () => {
        if (!document.hidden) refreshLatest();
      })
      .subscribe();

    const backupTimer = window.setInterval(() => {
      if (!document.hidden) refreshLatest();
    }, BACKUP_POLL_MS);

    return () => {
      window.clearInterval(backupTimer);
      document.removeEventListener("visibilitychange", resyncOnReturn);
      if (channel) void supabase.removeChannel(channel);
      channel = null;
    };
  }, [profile?.id, refresh]);

  /** The match is a parameter, so a move is stamped with the version of the board the player acted on. */
  const onMove = useCallback(
    (current: DuelMatch<TSnapshot>, move: unknown) => {
      if (current.status !== "active") return;
      void send(`/api/pvp/matches/${current.id}`, {
        action: "move",
        version: current.version,
        move,
      });
    },
    [send],
  );

  const balance = profile?.unlimitedGold ? Infinity : profile?.goldBalance ?? 0;

  return (
    <main className="duel-shell">
      <header className="floor-bar">
        <FloorBackLink
          confirmLeave={match?.status === "active"}
          confirmMessage="You have Gold staked on this match. Leaving won't resign it — you'll need to come back to finish, or use Resign to settle it now."
        />
        <span className="gold-balance floor-wallet">
          <Coins size={13} aria-hidden="true" />
          <strong>
            {/* profile null means "we don't know yet" (still loading, or the
                fetch that would have set it failed) -- never "zero". */}
            {profile
              ? profile.unlimitedGold
                ? "Unlimited"
                : profile.goldBalance.toLocaleString()
              : "—"}
          </strong>
        </span>
      </header>

      {error && (
        <div className="duel-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      {match ? (
        <DuelMatchFrame
          match={match}
          busy={busy}
          Board={Board}
          play={play}
          onMove={(move) => onMove(match, move)}
          onResign={() => void send(`/api/pvp/matches/${match.id}`, { action: "resign" })}
          onLeave={() => {
            dismissedMatch.current = match.id;
            setMatch(null);
          }}
        />
      ) : (
        <DuelLobby
          title={title}
          rules={rules}
          loaded={loaded}
          busy={busy}
          balance={balance}
          stake={stake}
          onStake={setStake}
          challenges={challenges}
          challengeName={challengeTarget ? challengeName : null}
          onOpen={() => void send(`/api/pvp/${game}`, { stake, opponentId: challengeTarget ?? undefined })}
          onAccept={(id) => void send(`/api/pvp/challenges/${id}`, { action: "accept" })}
          onCancel={(id) => void send(`/api/pvp/challenges/${id}`, { action: "cancel" })}
        />
      )}
    </main>
  );
}

function DuelLobby({
  title,
  rules,
  loaded,
  busy,
  balance,
  stake,
  onStake,
  challenges,
  challengeName,
  onOpen,
  onAccept,
  onCancel,
}: {
  title: string;
  rules: string;
  loaded: boolean;
  busy: boolean;
  balance: number;
  stake: number;
  onStake: (stake: number) => void;
  challenges: DuelChallenge[];
  /** The friend this lobby was opened to challenge, from the friends drawer's picker. Null for an ordinary visit. */
  challengeName: string | null;
  onOpen: () => void;
  onAccept: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const canAfford = stake >= MIN_DUEL_STAKE && balance >= stake;
  const mine = challenges.find((challenge) => challenge.mine) ?? null;
  const others = challenges.filter((challenge) => !challenge.mine);

  return (
    <div className="duel-lobby">
      <div className="floor-head">
        <div className="lobby-kicker">Head to head</div>
        <h1>{title}</h1>
        <p>{rules}</p>
      </div>

      <section className="duel-panel">
        <h2 className="floor-section-head">Your stake</h2>
        {challengeName && !mine && (
          <p className="duel-challenge-note">Challenging <strong>{challengeName}</strong></p>
        )}
        <StakePicker
          ariaLabel="Stake"
          picks={STAKE_QUICK_PICKS}
          value={stake}
          min={MIN_DUEL_STAKE}
          onChange={onStake}
        />
        <p className="duel-pot-note">
          {stake < MIN_DUEL_STAKE
            ? `Wager at least ${MIN_DUEL_STAKE.toLocaleString()} Gold to open a duel.`
            : <>
                You both put up {stake.toLocaleString()}. Winner takes {(stake * 2).toLocaleString()}.
                A draw returns each of you your own.
              </>}
        </p>

        {mine ? (
          <div className="duel-mine">
            <span>
              Your {mine.stake.toLocaleString()} Gold challenge is open — held until{" "}
              {mine.opponentId ? "they accept" : "someone takes it"}.
            </span>
            <button type="button" className="floor-play" disabled={busy} onClick={() => onCancel(mine.id)}>
              Withdraw
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="floor-play duel-open"
            disabled={busy || !loaded || !canAfford}
            onClick={onOpen}
          >
            {!loaded
              ? "…"
              : !canAfford
                ? "Not enough Gold"
                : challengeName
                  ? `Challenge ${challengeName}`
                  : `Open a ${stake.toLocaleString()} Gold challenge`}
          </button>
        )}
        {!mine && loaded && stake >= MIN_DUEL_STAKE && balance < stake && <GoldShortfallHint needed={stake} />}
      </section>

      <section className="duel-panel">
        <h2 className="floor-section-head">Waiting for an opponent</h2>
        {others.length === 0 ? (
          <p className="duel-empty">
            {loaded
              ? "Nobody is waiting right now. Open a challenge and the next player in takes it."
              : "Looking…"}
          </p>
        ) : (
          <ul className="duel-challenge-list">
            {others.map((challenge) => (
              <li key={challenge.id} className="duel-challenge">
                <span
                  className="duel-avatar"
                  style={{ background: challenge.challenger.accent }}
                  aria-hidden="true"
                >
                  {challenge.challenger.initials}
                </span>
                <span className="duel-challenge-identity">
                  <strong>{challenge.challenger.displayName}</strong>
                  <small>
                    {challenge.opponentId ? "Challenged you" : "Open to anyone"}
                  </small>
                </span>
                <span className="duel-challenge-stake">{challenge.stake.toLocaleString()}</span>
                <button
                  type="button"
                  className="floor-play"
                  disabled={busy || balance < challenge.stake}
                  onClick={() => onAccept(challenge.id)}
                >
                  {balance < challenge.stake ? "Low Gold" : "Accept"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="duel-footnote">
        No house cut. Every Gold staked at {title} goes to the other player.
      </p>
    </div>
  );
}

function DuelMatchFrame<TSnapshot>({
  match,
  busy,
  Board,
  play,
  onMove,
  onResign,
  onLeave,
}: {
  match: DuelMatch<TSnapshot>;
  busy: boolean;
  Board: ComponentType<DuelBoardProps<TSnapshot>>;
  play: (effect: SoundEffect) => void;
  onMove: (move: unknown) => void;
  onResign: () => void;
  onLeave: () => void;
}) {
  const you = match.players[match.yourSeat];
  const them = match.players[match.yourSeat === 0 ? 1 : 0];
  const settled = match.status === "settled";
  const won = settled && match.winnerSeat === match.yourSeat;
  const drew = settled && match.winnerSeat === null;

  const announcedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!settled || announcedRef.current === match.id) return;
    announcedRef.current = match.id;
    play(won ? "win-modest" : "lose");
  }, [settled, won, match.id, play]);

  return (
    <div className="duel-match">
      <div className="duel-scoreline">
        <PlayerChip player={you} label="You" />
        <span className="duel-pot">
          <Coins size={12} aria-hidden="true" />
          <strong>{match.pot.toLocaleString()}</strong>
        </span>
        <PlayerChip player={them} label="Opponent" />
      </div>

      <div className="duel-board">
        <Board
          state={match.state}
          yourSeat={match.yourSeat}
          status={match.status}
          busy={busy || settled}
          onMove={onMove}
        />
      </div>

      {settled ? (
        <div className={clsx("duel-result", won && "duel-result-won", drew && "duel-result-drew")}>
          <WinCelebration active={won} amount={match.pot} />
          <strong>{drew ? "Draw" : won ? "You win" : "You lose"}</strong>
          <span>{match.outcome?.reason ?? ""}</span>
          <span className="duel-result-gold">
            {drew
              ? `Your ${match.stake.toLocaleString()} came back.`
              : won
                ? `+${match.pot.toLocaleString()} Gold`
                : `−${match.stake.toLocaleString()} Gold`}
          </span>
          {/* Clears the finished match from the client only. The row is
              already settled and paid; there is nothing to tell the server. */}
          <button type="button" className="floor-play" onClick={onLeave}>Play again</button>
        </div>
      ) : (
        <div className="duel-controls">
          <button type="button" className="duel-resign" disabled={busy} onClick={onResign}>
            Resign
          </button>
        </div>
      )}
    </div>
  );
}

function PlayerChip({ player, label }: { player: DuelPlayer; label: string }) {
  return (
    <span className="duel-player">
      <span className="duel-avatar" style={{ background: player.accent }} aria-hidden="true">
        {player.initials}
      </span>
      <span className="duel-player-identity">
        <strong>{player.displayName}</strong>
        <small>{label}</small>
      </span>
    </span>
  );
}
