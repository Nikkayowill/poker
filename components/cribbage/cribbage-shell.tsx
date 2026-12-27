"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import clsx from "clsx";
import { Coins } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { WinCelebration } from "@/components/celebration/win-celebration";
import { useAppShell } from "@/components/shell/app-shell";
import { StakePicker } from "@/components/pvp/stake-picker";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import type { SoundEffect } from "@/lib/audio/sound-effects";
import { CRIB_STATE_CHANGED, cribLobbyChannelName, cribTableChannelName } from "@/lib/cribbage/crib-channel";
import type { CribbageSeat, CribbageSnapshot } from "@/lib/cribbage/engine";
import type { PlayerProfile } from "@/lib/profile/types";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import { browserSupabase } from "@/lib/supabase/browser-client";
import { createRequestSequence } from "@/lib/ui/request-sequence";

const STAKE_QUICK_PICKS = [MIN_DUEL_STAKE, 1000, 5000, 10_000, 25_000] as const;

/** Safety net for a realtime socket that went stale without reporting an error. */
const BACKUP_POLL_MS = 15_000;

const DEFAULT_RETRY_AFTER_SECONDS = 5;

interface CribbagePlayer {
  profileId: string;
  seat: CribbageSeat;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  accent: string;
}

interface CribbageTable {
  id: string;
  status: "waiting" | "active" | "completed" | "cancelled";
  version: number;
  stake: number;
  pot: number;
  hostId: string;
  minSeatsToStart: number;
  maxSeats: number;
  yourSeat: CribbageSeat | null;
  isHost: boolean;
  canStart: boolean;
  players: CribbagePlayer[];
  winnerId: string | null;
  forfeitedIds: string[];
  yourPayout: number | null;
  state: CribbageSnapshot | null;
}

interface CribbageOpenTable {
  id: string;
  hostName: string;
  stake: number;
  seatedCount: number;
  maxSeats: number;
  createdAt: string;
  mine: boolean;
}

/** `onMove` carries no version: the shell stamps it, so no board can forget the concurrency guard. */
export interface CribbageBoardProps {
  state: CribbageSnapshot;
  yourSeat: CribbageSeat | null;
  players: CribbagePlayer[];
  busy: boolean;
  onMove: (move: unknown) => void;
}

interface LobbyResponse {
  table: CribbageTable | null;
  tables: CribbageOpenTable[];
  profile: PlayerProfile;
  error?: string;
}

export function CribbageShell({ Board }: { Board: ComponentType<CribbageBoardProps> }) {
  const [table, setTable] = useState<CribbageTable | null>(null);
  // A primitive, not `table` itself, so the realtime effect below only
  // resubscribes on join/leave -- not on every version bump a move causes.
  const tableId = table?.id ?? null;
  const [openTables, setOpenTables] = useState<CribbageOpenTable[]>([]);
  const { profile, setProfile, setImmersive } = useAppShell();
  const [stake, setStake] = useState<number>(MIN_DUEL_STAKE);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setImmersive(Boolean(table));
  }, [table, setImmersive]);

  const [sequence] = useState(() => createRequestSequence<CribbageTable>());
  const mounted = useRef(true);
  const pausedUntil = useRef(0);
  const play = useArcadeSound({ gameSounds: true });

  const applyResponse = useCallback((data: Partial<LobbyResponse>) => {
    if (data.profile) setProfile(data.profile);
    if (data.tables) setOpenTables(data.tables);
    if (data.table !== undefined && sequence.admit(data.table)) {
      setTable((current) => {
        if (data.table === null && current?.status === "completed") return current;
        return data.table ?? null;
      });
    }
  }, [sequence, setProfile]);

  const refresh = useCallback(async () => {
    const ticket = sequence.beginRead();
    if (!ticket) return;
    try {
      const response = await fetch("/api/cribbage", { cache: "no-store" });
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
      // A dropped poll is not worth a banner; the next one is two seconds away.
    } finally {
      if (mounted.current) setLoaded(true);
    }
  }, [applyResponse, sequence]);

  const send = useCallback(async (url: string, body: unknown) => {
    const done = sequence.beginWrite();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as Partial<LobbyResponse> & { round?: CribbageTable };
      if (!mounted.current) return;
      if (data.profile) setProfile(data.profile);
      if (!response.ok) {
        setError(data.error ?? "That did not go through.");
        if (data.round && sequence.admit(data.round)) setTable(data.round);
        return;
      }
      if (data.table !== undefined && sequence.admit(data.table)) setTable(data.table);
      if (data.tables) setOpenTables(data.tables);
    } catch {
      if (mounted.current) setError("Could not reach the table. Check your connection.");
    } finally {
      done();
      if (mounted.current) setBusy(false);
    }
  }, [sequence, setProfile]);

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
    if (!supabase) return;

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

    const channelName = tableId ? cribTableChannelName(tableId) : cribLobbyChannelName();
    let channel: RealtimeChannel | null = supabase
      .channel(channelName)
      .on("broadcast", { event: CRIB_STATE_CHANGED }, () => {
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
  }, [tableId, refresh]);

  const onMove = useCallback(
    (current: CribbageTable, move: unknown) => {
      if (current.status !== "active") return;
      void send(`/api/cribbage/${current.id}`, { action: "move", version: current.version, move });
    },
    [send],
  );

  const balance = profile?.unlimitedGold ? Infinity : profile?.goldBalance ?? 0;

  return (
    <main className="duel-shell crib-shell">
      <header className="floor-bar">
        <FloorBackLink
          confirmLeave={table?.status === "active"}
          confirmMessage="You have Gold staked on this table. Leaving won't end it, and if the table waits on you past your turn clock you forfeit your stake."
        />
        <span className="gold-balance floor-wallet">
          <Coins size={13} aria-hidden="true" />
          <strong>
            {/* profile null means "we don't know yet" (still loading, or the
                fetch that would have set it failed) -- never "zero". */}
            {profile ? (profile.unlimitedGold ? "Unlimited" : profile.goldBalance.toLocaleString()) : "—"}
          </strong>
        </span>
      </header>

      {error && (
        <div className="duel-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">×</button>
        </div>
      )}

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
            onLeave={() => setTable(null)}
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
    </main>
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
  openTables: CribbageOpenTable[];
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
        <button type="button" className="floor-play duel-open" disabled={busy || !loaded || !canAfford} onClick={onOpen}>
          {!loaded ? "…" : !canAfford ? "Not enough Gold" : `Open a ${stake.toLocaleString()} Gold table`}
        </button>
        {loaded && stake >= MIN_DUEL_STAKE && balance < stake && <GoldShortfallHint needed={stake} />}
      </section>

      <section className="duel-panel">
        <h2 className="floor-section-head">Open tables</h2>
        {openTables.length === 0 ? (
          <p className="duel-empty">{loaded ? "No tables open right now. Open one and others can join." : "Looking…"}</p>
        ) : (
          <ul className="duel-challenge-list">
            {openTables.map((t) => (
              <li key={t.id} className="duel-challenge crib-open-table">
                <span className="duel-challenge-identity">
                  <strong>{t.hostName}&rsquo;s table</strong>
                  <small>{t.seatedCount} of {t.maxSeats} seated</small>
                </span>
                <span className="duel-challenge-stake">{t.stake.toLocaleString()}</span>
                <button
                  type="button"
                  className="floor-play"
                  disabled={busy || balance < t.stake || t.seatedCount >= t.maxSeats}
                  onClick={() => onJoin(t.id)}
                >
                  {t.seatedCount >= t.maxSeats ? "Full" : balance < t.stake ? "Low Gold" : "Join"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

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
  table: CribbageTable;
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

      <ol className="crib-seats" aria-label="Seated players">
        {Array.from({ length: table.maxSeats }, (_, seat) => {
          const player = table.players.find((p) => p.seat === seat);
          return (
            <li key={seat} className={clsx("crib-seat", !player && "crib-seat-open")}>
              {player ? (
                <>
                  <span className="duel-avatar" style={{ background: player.accent }} aria-hidden="true">
                    {player.initials}
                  </span>
                  <span className="duel-player-identity">
                    <strong>{player.displayName}</strong>
                    <small>{player.profileId === table.hostId ? "Host" : `Seat ${seat + 1}`}</small>
                  </span>
                </>
              ) : (
                <span className="crib-seat-empty">Open seat</span>
              )}
            </li>
          );
        })}
      </ol>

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
  table: CribbageTable;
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
  // A forfeit has no winner: whoever resigned or ran out of time loses their
  // stake and everyone else is refunded plus a share of it.
  const forfeit = completed && table.winnerId === null;
  const youForfeited = forfeit && yourId !== null && table.forfeitedIds.includes(yourId);
  const net = table.yourPayout === null ? (won ? table.pot - table.stake : -table.stake) : table.yourPayout - table.stake;
  const headline = won
    ? "You win"
    : !forfeit
      ? `${winner?.displayName ?? "Someone"} wins`
      : youForfeited
        ? table.state?.winReason === "Timeout" ? "You ran out of time" : "You resigned"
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
            className={clsx("crib-score-chip", player.seat === table.yourSeat && "crib-score-chip-you")}
            role="listitem"
          >
            <span className="duel-avatar" style={{ background: player.accent }} aria-hidden="true">
              {player.initials}
            </span>
            <strong>{table.state?.scores[player.seat] ?? 0}</strong>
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
