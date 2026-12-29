"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import clsx from "clsx";
import { Coins } from "lucide-react";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { useAppShell } from "@/components/shell/app-shell";
import { WinCelebration } from "@/components/celebration/win-celebration";
import { AccountGate } from "@/components/shared/account-gate";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import type { SoundEffect } from "@/lib/audio/sound-effects";
import { MIN_DUEL_STAKE, type DuelSeat } from "@/lib/pvp/match-contract";
import { PVP_STATE_CHANGED, pvpChannelName } from "@/lib/pvp/duel-channel";
import type { DuelChallengeView, DuelMatchView } from "@/lib/server/pvp-match-service";
import { StakePicker } from "./stake-picker";
import {
  PlayerAvatar,
  PlayerIdentity,
  spendableGold,
  STAKE_QUICK_PICKS,
  TableShellFrame,
  useBackedUpInvalidations,
  useTableRequests,
} from "./table-kit";

type DuelMatch<TSnapshot = unknown> = Omit<DuelMatchView, "state"> & { state: TSnapshot | null };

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

interface LobbyResponse<TSnapshot> {
  match: DuelMatch<TSnapshot> | null;
  challenges: DuelChallengeView[];
  /** Where the match really stands, sent with a refused move. */
  round: DuelMatch<TSnapshot>;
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
  const [challenges, setChallenges] = useState<DuelChallengeView[]>([]);
  const { profile, setImmersive } = useAppShell();
  const [stake, setStake] = useState<number>(MIN_DUEL_STAKE);
  const [challengeTarget, setChallengeTarget] = useState<string | null>(null);
  const [challengeName, setChallengeName] = useState<string | null>(null);

  useEffect(() => {
    setImmersive(Boolean(match));
  }, [match, setImmersive]);

  // The result card the player closed with Play again. The server keeps
  // listing a settled match for a short grace window, and it must not come back.
  const dismissedMatch = useRef<string | null>(null);
  const play = useArcadeSound({ gameSounds: true });

  const { loaded, busy, error, setError, refresh, send, pausedUntil } = useTableRequests<
    LobbyResponse<TSnapshot>,
    DuelMatch<TSnapshot>
  >(
    `/api/pvp/${game}`,
    useCallback((data, source, admit) => {
      if (source === "refused") {
        if (data.round && admit(data.round)) setMatch(data.round);
        return;
      }
      if (data.challenges) setChallenges(data.challenges);
      const next = data.match;
      if (next === undefined) return !data.challenges;
      if (source === "read" && next?.status === "settled" && next.id === dismissedMatch.current) return;
      if (!admit(next)) return;
      // A poll drops a settled match from the lobby; keep its result card up until the player leaves it.
      setMatch((current) => (source === "read" && next === null && current?.status === "settled" ? current : next));
    }, []),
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

  useBackedUpInvalidations(profile ? pvpChannelName(profile.id) : null, PVP_STATE_CHANGED, refresh, pausedUntil);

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

  const balance = spendableGold(profile);

  return (
    <TableShellFrame
      back={
        <FloorBackLink
          confirmLeave={match?.status === "active"}
          confirmMessage="You have Gold staked on this match. Leaving won't resign it — you'll need to come back to finish, or use Resign to settle it now."
        />
      }
      error={error}
      onDismissError={() => setError(null)}
    >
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
    </TableShellFrame>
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
  challenges: DuelChallengeView[];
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
          <AccountGate>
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
            {loaded && stake >= MIN_DUEL_STAKE && balance < stake && <GoldShortfallHint needed={stake} />}
          </AccountGate>
        )}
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
                <PlayerAvatar player={challenge.challenger} />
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
        <span className="duel-player"><PlayerIdentity player={you} label="You" /></span>
        <span className="duel-pot">
          <Coins size={12} aria-hidden="true" />
          <strong>{match.pot.toLocaleString()}</strong>
        </span>
        <span className="duel-player"><PlayerIdentity player={them} label="Opponent" /></span>
      </div>

      <div className="duel-board">
        {match.state !== null ? (
          <Board
            state={match.state}
            yourSeat={match.yourSeat}
            status={match.status}
            busy={busy || settled}
            onMove={onMove}
          />
        ) : !settled && (
          <p className="duel-empty" role="status">
            Waiting for {them.displayName} to arrive. If they don&apos;t within a minute, both stakes go back.
          </p>
        )}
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
      ) : match.state !== null && (
        <div className="duel-controls">
          <button type="button" className="duel-resign" disabled={busy} onClick={onResign}>
            Resign
          </button>
        </div>
      )}
    </div>
  );
}
