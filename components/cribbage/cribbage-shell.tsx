"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import clsx from "clsx";
import { Coins } from "lucide-react";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { WinCelebration } from "@/components/celebration/win-celebration";
import {
  OpenTableList,
  PlayerAvatar,
  spendableGold,
  STAKE_QUICK_PICKS,
  TableShellFrame,
  useBackedUpInvalidations,
  useTableRequests,
  WaitingSeats,
} from "@/components/pvp/table-kit";
import { useAppShell } from "@/components/shell/app-shell";
import { StakePicker } from "@/components/pvp/stake-picker";
import { AccountGate } from "@/components/shared/account-gate";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import type { SoundEffect } from "@/lib/audio/sound-effects";
import { CRIB_STATE_CHANGED, cribLobbyChannelName, cribTableChannelName } from "@/lib/cribbage/crib-channel";
import type { CribbageSeat, CribbageSnapshot } from "@/lib/cribbage/engine";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import type { CribbageOpenTableView, CribbagePlayerView, CribbageTableView } from "@/lib/server/cribbage-service";

/** `onMove` carries no version: the shell stamps it, so no board can forget the concurrency guard. */
export interface CribbageBoardProps {
  state: CribbageSnapshot;
  yourSeat: CribbageSeat | null;
  players: CribbagePlayerView[];
  busy: boolean;
  onMove: (move: unknown) => void;
}

interface LobbyResponse {
  table: CribbageTableView | null;
  tables: CribbageOpenTableView[];
  /** Where the table really stands, sent with a refused move. */
  round: CribbageTableView;
}

export function CribbageShell({ Board }: { Board: ComponentType<CribbageBoardProps> }) {
  const [table, setTable] = useState<CribbageTableView | null>(null);
  // A primitive, not `table` itself, so the realtime effect below only
  // resubscribes on join/leave -- not on every version bump a move causes.
  const tableId = table?.id ?? null;
  const [openTables, setOpenTables] = useState<CribbageOpenTableView[]>([]);
  const { profile, setImmersive } = useAppShell();
  const [stake, setStake] = useState<number>(MIN_DUEL_STAKE);

  useEffect(() => {
    setImmersive(Boolean(table));
  }, [table, setImmersive]);

  // The result card the player closed with Play again. The server keeps listing that table for a while.
  const dismissedTable = useRef<string | null>(null);
  const play = useArcadeSound({ gameSounds: true });

  const { loaded, busy, error, setError, refresh, send, pausedUntil } = useTableRequests<LobbyResponse, CribbageTableView>(
    "/api/cribbage",
    useCallback((data, source, admit) => {
      if (source === "refused") {
        if (data.round && admit(data.round)) setTable(data.round);
        return;
      }
      if (data.tables) setOpenTables(data.tables);
      const next = data.table;
      if (source === "read" && next?.status === "completed" && next.id === dismissedTable.current) return;
      if (next === undefined || !admit(next)) return;
      // A poll drops a finished table from the lobby; keep its result card up until the player leaves it.
      setTable((current) => (source === "read" && next === null && current?.status === "completed" ? current : next));
    }, []),
  );

  useBackedUpInvalidations(
    tableId ? cribTableChannelName(tableId) : cribLobbyChannelName(),
    CRIB_STATE_CHANGED,
    refresh,
    pausedUntil,
  );

  const onMove = useCallback(
    (current: CribbageTableView, move: unknown) => {
      if (current.status !== "active") return;
      void send(`/api/cribbage/${current.id}`, { action: "move", version: current.version, move });
    },
    [send],
  );

  const balance = spendableGold(profile);

  return (
    <TableShellFrame
      className="crib-shell"
      back={
        <FloorBackLink
          confirmLeave={table?.status === "active"}
          confirmMessage="You have Gold staked on this table. Leaving won't end it, and if the table waits on you past your turn clock you forfeit your stake."
        />
      }
      error={error}
      onDismissError={() => setError(null)}
    >
      {table ? (
        table.status === "waiting" ? (
          <CribbageWaitingRoom
            table={table}
            busy={busy}
            onStart={() => void send(`/api/cribbage/${table.id}`, { action: "start" })}
            onLeave={() => void send(`/api/cribbage/${table.id}`, { action: "leave" })}
          />
        ) : (
          <CribbageMatchFrame
            table={table}
            busy={busy}
            Board={Board}
            play={play}
            onMove={(move) => onMove(table, move)}
            onResign={() => void send(`/api/cribbage/${table.id}`, { action: "resign" })}
            onLeave={() => {
              dismissedTable.current = table.id;
              setTable(null);
            }}
          />
        )
      ) : (
        <CribbageLobby
          loaded={loaded}
          busy={busy}
          balance={balance}
          stake={stake}
          onStake={setStake}
          openTables={openTables}
          onOpen={() => void send("/api/cribbage", { stake })}
          onJoin={(id) => void send(`/api/cribbage/${id}`, { action: "join" })}
        />
      )}
    </TableShellFrame>
  );
}

function CribbageLobby({
  loaded,
  busy,
  balance,
  stake,
  onStake,
  openTables,
  onOpen,
  onJoin,
}: {
  loaded: boolean;
  busy: boolean;
  balance: number;
  stake: number;
  onStake: (stake: number) => void;
  openTables: CribbageOpenTableView[];
  onOpen: () => void;
  onJoin: (id: string) => void;
}) {
  const canAfford = stake >= MIN_DUEL_STAKE && balance >= stake;

  return (
    <div className="duel-lobby">
      <div className="floor-head">
        <div className="lobby-kicker">3-4 players, winner takes the pot</div>
        <h1>Cribbage</h1>
        <p>Deal, discard to the crib, peg to 31, count your hand. First to 121 wins it all.</p>
      </div>

      <section className="duel-panel">
        <h2 className="floor-section-head">Open a table</h2>
        <StakePicker ariaLabel="Stake" picks={STAKE_QUICK_PICKS} value={stake} min={MIN_DUEL_STAKE} onChange={onStake} />
        <p className="duel-pot-note">
          {stake < MIN_DUEL_STAKE
            ? `Wager at least ${MIN_DUEL_STAKE.toLocaleString()} Gold to open a table.`
            : <>Everyone seated puts up {stake.toLocaleString()}. Whoever reaches 121 first takes the whole pot.</>}
        </p>
        <AccountGate>
          <button type="button" className="floor-play duel-open" disabled={busy || !loaded || !canAfford} onClick={onOpen}>
            {!loaded ? "…" : !canAfford ? "Not enough Gold" : `Open a ${stake.toLocaleString()} Gold table`}
          </button>
          {loaded && stake >= MIN_DUEL_STAKE && balance < stake && <GoldShortfallHint needed={stake} />}
        </AccountGate>
      </section>

      <OpenTableList
        tables={openTables.map((t) => ({ ...t, price: t.stake }))}
        loaded={loaded}
        busy={busy}
        balance={balance}
        onJoin={onJoin}
      />

      <p className="duel-footnote">No house cut. Every Gold staked at this table goes to whoever wins it.</p>
    </div>
  );
}

function CribbageWaitingRoom({
  table,
  busy,
  onStart,
  onLeave,
}: {
  table: CribbageTableView;
  busy: boolean;
  onStart: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="crib-waiting">
      <div className="floor-head">
        <div className="lobby-kicker">{table.stake.toLocaleString()} Gold each · pot {table.pot.toLocaleString()}</div>
        <h1>Waiting for players</h1>
        <p>
          {table.players.length} of {table.maxSeats} seated
          {table.players.length >= table.minSeatsToStart ? " — the table starts the instant it fills." : "."}
        </p>
      </div>

      <WaitingSeats table={table} maxSeats={table.maxSeats} guestLabel={(seat) => `Seat ${seat + 1}`} />

      <div className="duel-controls crib-waiting-controls">
        {table.canStart && (
          <button type="button" className="floor-play" disabled={busy} onClick={onStart}>
            Start now ({table.players.length} players)
          </button>
        )}
        <button type="button" className="duel-resign" disabled={busy} onClick={onLeave}>
          Leave table
        </button>
      </div>
    </div>
  );
}

function CribbageMatchFrame({
  table,
  busy,
  Board,
  play,
  onMove,
  onResign,
  onLeave,
}: {
  table: CribbageTableView;
  busy: boolean;
  Board: ComponentType<CribbageBoardProps>;
  play: (effect: SoundEffect) => void;
  onMove: (move: unknown) => void;
  onResign: () => void;
  onLeave: () => void;
}) {
  const completed = table.status === "completed";
  const yourId = table.players.find((p) => p.seat === table.yourSeat)?.profileId ?? null;
  const won = completed && table.winnerId !== null && yourId === table.winnerId;
  const winner = completed ? table.players.find((p) => p.profileId === table.winnerId) : null;
  // Quitting or running out of time loses the stake at once, and the rest play on for the pot.
  const youForfeited = completed && yourId !== null && table.forfeitedIds.includes(yourId);
  const net = table.yourPayout === null ? (won ? table.pot - table.stake : -table.stake) : table.yourPayout - table.stake;
  const headline = won
    ? "You win"
    : youForfeited
      ? table.state?.winReason === "Timeout" ? "You ran out of time" : "You resigned"
      : table.winnerId !== null
        ? `${winner?.displayName ?? "Someone"} wins`
        : "Table ended early";

  const announcedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!completed || announcedRef.current === table.id) return;
    announcedRef.current = table.id;
    play(net > 0 ? "win-modest" : "lose");
  }, [completed, net, table.id, play]);

  return (
    <div className="duel-match crib-match">
      <div className="crib-scoreline" role="list" aria-label="Scores">
        {table.players.map((player) => (
          <span
            key={player.profileId}
            className={clsx(
              "crib-score-chip",
              player.seat === table.yourSeat && "crib-score-chip-you",
              table.forfeitedIds.includes(player.profileId) && "crib-score-chip-left",
            )}
            role="listitem"
          >
            <PlayerAvatar player={player} />
            <strong>{table.forfeitedIds.includes(player.profileId) ? "Left" : table.state?.scores[player.seat] ?? 0}</strong>
          </span>
        ))}
        <span className="duel-pot">
          <Coins size={12} aria-hidden="true" />
          <strong>{table.pot.toLocaleString()}</strong>
        </span>
      </div>

      <div className="duel-board">
        {table.state && (
          <Board
            state={table.state}
            yourSeat={table.yourSeat}
            players={table.players}
            busy={busy || completed}
            onMove={onMove}
          />
        )}
      </div>

      {completed ? (
        <div className={clsx("duel-result", won && "duel-result-won")}>
          <WinCelebration active={won} amount={net} />
          <strong>{headline}</strong>
          <span className="duel-result-gold">
            {net > 0 ? `+${net.toLocaleString()} Gold` : net < 0 ? `−${(-net).toLocaleString()} Gold` : "Stake returned"}
          </span>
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
