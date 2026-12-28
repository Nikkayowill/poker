"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ConnectionState } from "@/components/table/poker-table";
import type { GameSnapshot } from "@/lib/game/types";
import { TABLE_STATE_CHANGED, parseTableStateChanged, tableChannelName } from "@/lib/game/table-channel";
import {
  classifyAdvance,
  planAdvanceRetry,
  planTurnClock,
  type AdvanceOutcome,
  type TurnClockInput,
} from "@/lib/game/turn-clock";
import type { PlayerProfile } from "@/lib/profile/types";
import { browserSupabase } from "@/lib/supabase/browser-client";

const MAX_REFRESH_RETRIES = 4;
const REFRESH_RETRY_BASE_MS = 250;
const REFRESH_RETRY_MAX_MS = 2_000;
const RECONNECTING_AFTER_FAILURES = 2;
const MAX_CATCH_UP_REFRESHES = 3;

/**
 * The table the player is looking at, kept current: realtime invalidations, refetches after a dropped connection,
 * and the request that advances a turn whose clock has run out.
 */
export function useTableSync(setProfile: (profile: PlayerProfile) => void) {
  const [game, setGame] = useState<GameSnapshot | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connected");
  const gameId = game?.id;
  const gameVersionRef = useRef(game?.version ?? 0);
  // The table `leave()` last cleared. Requests already in flight for it still resolve afterwards, and their
  // snapshots would put the player back at a table they left.
  const leftGameIdRef = useRef<string | null>(null);

  useEffect(() => {
    gameVersionRef.current = game?.version ?? 0;
  }, [game?.version]);

  const ingest = useCallback((data: { game: GameSnapshot; persistence: string; profile?: PlayerProfile }) => {
    leftGameIdRef.current = null;
    setGame((current) => (
      current && current.id === data.game.id && current.version > data.game.version
        ? current
        : data.game
    ));
    setConnectionState("connected");
    if (data.profile) setProfile(data.profile);
  }, [setProfile]);

  const refresh = useCallback(async (id: string, opts?: { force?: boolean }) => {
    const response = await fetch(`/api/games/${id}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not refresh the table.");
    if (opts?.force || data.game.id !== leftGameIdRef.current) ingest(data);
    return data as { game: GameSnapshot; persistence: string };
  }, [ingest]);

  // Never throws. The turn clock needs the status to decide whether a retry
  // can help, so failures come back as a value instead.
  const advanceTable = useCallback(async (id: string): Promise<
    | { ok: true; game: GameSnapshot; retryAfterMs: number | null }
    | { ok: false; status: number | null }
  > => {
    let response: Response;
    try {
      response = await fetch(`/api/games/${id}/advance`, { method: "POST" });
    } catch {
      return { ok: false, status: null };
    }
    const data = (await response.json().catch(() => null)) as
      | { game?: GameSnapshot; persistence?: string; retryAfterMs?: number | null }
      | null;
    if (!response.ok || !data?.game) return { ok: false, status: response.status };
    const game = data.game;
    if (game.id !== leftGameIdRef.current) ingest({ game, persistence: data.persistence ?? "" });
    return { ok: true, game, retryAfterMs: typeof data.retryAfterMs === "number" ? data.retryAfterMs : null };
  }, [ingest]);

  useEffect(() => {
    let disposed = false;
    let running = false;
    let consecutiveRetries = 0;
    let retryTimer: number | null = null;

    const clearRetry = () => {
      if (retryTimer === null) return;
      window.clearTimeout(retryTimer);
      retryTimer = null;
    };

    // A finished match gets no more broadcasts or deadlines, so a resume-time refresh that loses to the network
    // coming back must retry.
    const attempt = () => {
      if (disposed || !gameId || running) return;
      clearRetry();
      running = true;
      void refresh(gameId)
        .then(() => { consecutiveRetries = 0; })
        .catch(() => {
          if (disposed) return;
          if (!window.navigator.onLine) setConnectionState("offline");
          else if (consecutiveRetries + 1 >= RECONNECTING_AFTER_FAILURES) setConnectionState("reconnecting");
          if (consecutiveRetries >= MAX_REFRESH_RETRIES) {
            consecutiveRetries = 0;
            return;
          }
          const delay = Math.min(
            REFRESH_RETRY_BASE_MS * 2 ** consecutiveRetries,
            REFRESH_RETRY_MAX_MS,
          );
          consecutiveRetries += 1;
          retryTimer = window.setTimeout(attempt, delay);
        })
        .finally(() => { running = false; });
    };

    const markOffline = () => setConnectionState("offline");
    const reconnect = () => {
      setConnectionState("reconnecting");
      attempt();
    };
    const resyncOnReturn = () => {
      if (document.hidden) return;
      attempt();
    };
    window.addEventListener("offline", markOffline);
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", resyncOnReturn);
    window.addEventListener("focus", resyncOnReturn);
    if (!window.navigator.onLine) markOffline();
    return () => {
      disposed = true;
      clearRetry();
      window.removeEventListener("offline", markOffline);
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", resyncOnReturn);
      window.removeEventListener("focus", resyncOnReturn);
    };
  }, [gameId, refresh]);

  useEffect(() => {
    // The shared client, never a fresh one: a second createClient here means
    // a second GoTrueClient racing the first to refresh the same session.
    const supabase = browserSupabase();
    if (!gameId || !supabase) return;
    let disposed = false;
    let refreshRunning = false;
    let refreshQueued = false;
    let pendingVersion = gameVersionRef.current;
    let consecutiveFailures = 0;
    let catchUps = 0;
    let retryTimer: number | null = null;
    let channelDropped = false;

    const clearRefreshRetry = () => {
      if (retryTimer === null) return;
      window.clearTimeout(retryTimer);
      retryTimer = null;
    };

    const scheduleRefreshRetry = () => {
      if (disposed || retryTimer !== null) return;
      if (consecutiveFailures > MAX_REFRESH_RETRIES) {
        consecutiveFailures = 0;
        setConnectionState(window.navigator.onLine ? "reconnecting" : "offline");
        return;
      }
      const delay = Math.min(
        REFRESH_RETRY_BASE_MS * 2 ** Math.max(0, consecutiveFailures - 1),
        REFRESH_RETRY_MAX_MS,
      );
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        refreshLatest();
      }, delay);
    };

    const refreshLatest = () => {
      if (disposed) return;
      if (refreshRunning) {
        refreshQueued = true;
        return;
      }
      clearRefreshRetry();
      refreshRunning = true;
      refreshQueued = false;
      let fetchedVersion: number | null = null;
      void refresh(gameId)
        .then((data) => {
          fetchedVersion = data.game.version;
          consecutiveFailures = 0;
        })
        .catch(() => {
          consecutiveFailures += 1;
          if (disposed) return;
          if (!window.navigator.onLine) setConnectionState("offline");
          else if (consecutiveFailures >= RECONNECTING_AFTER_FAILURES) setConnectionState("reconnecting");
        })
        .finally(() => {
          refreshRunning = false;
          if (disposed) return;
          if (fetchedVersion === null) {
            scheduleRefreshRetry();
            return;
          }
          if (refreshQueued || fetchedVersion < pendingVersion) {
            catchUps += 1;
            if (catchUps <= MAX_CATCH_UP_REFRESHES) {
              refreshLatest();
              return;
            }
          }
          catchUps = 0;
          refreshQueued = false;
          pendingVersion = Math.min(pendingVersion, fetchedVersion);
        });
    };

    let channel: RealtimeChannel | null = supabase
      .channel(tableChannelName(gameId))
      .on(
        "broadcast",
        { event: TABLE_STATE_CHANGED },
        (payload) => {
          const event = parseTableStateChanged(payload.payload);
          if (
            !event
            || event.version <= Math.max(pendingVersion, gameVersionRef.current)
          ) return;
          pendingVersion = event.version;
          refreshLatest();
        },
      )
      .subscribe((status) => {
        // removeChannel in the cleanup below reports CLOSED after this table
        // is already gone, and that must not flag a reconnect on the next one.
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          if (!channelDropped) {
            setConnectionState("connected");
            return;
          }
          channelDropped = false;
          refreshLatest();
          return;
        }
        if (
          status === "CHANNEL_ERROR"
          || status === "TIMED_OUT"
          || status === "CLOSED"
        ) {
          channelDropped = true;
          setConnectionState(window.navigator.onLine ? "reconnecting" : "offline");
        }
      });
    return () => {
      disposed = true;
      clearRefreshRetry();
      if (channel) void supabase.removeChannel(channel);
      channel = null;
    };
  }, [gameId, refresh]);

  const currentSeat = game?.seats.find((seat) => seat.isCurrent) ?? null;
  const humanSeats = (game?.seats ?? [])
    .filter((seat) => seat.isHuman)
    .sort((a, b) => a.position - b.position);
  const clockInput: TurnClockInput = {
    isSeated: Boolean(game?.isSeated),
    turnDeadlineAt: game?.turnDeadlineAt ?? null,
    nextHandAt: game?.nextHandAt ?? null,
    currentIsHuman: Boolean(currentSeat?.isHuman),
    currentIsMine: Boolean(currentSeat?.isMine),
    myHumanRank: humanSeats.findIndex((seat) => seat.isMine),
  };
  const {
    isSeated, turnDeadlineAt, nextHandAt, currentIsHuman, currentIsMine, myHumanRank,
  } = clockInput;

  useEffect(() => {
    if (!gameId) return;
    const plan = planTurnClock(
      { isSeated, turnDeadlineAt, nextHandAt, currentIsHuman, currentIsMine, myHumanRank },
      Date.now(),
    );
    if (plan.kind === "idle") return;

    const planned = { turnDeadlineAt, nextHandAt };
    let disposed = false;
    let timer: number | null = null;
    let attempt = 0;
    let networkFailures = 0;

    const retry = (outcome: AdvanceOutcome) => {
      const next = planAdvanceRetry(outcome, attempt);
      attempt += 1;
      if (next.kind === "retry") timer = window.setTimeout(fire, next.delayMs);
    };

    function fire() {
      timer = null;
      if (disposed || !gameId) return;
      if (!window.navigator.onLine) {
        setConnectionState("offline");
        retry({ kind: "failed", status: null });
        return;
      }
      void advanceTable(gameId).then((result) => {
        if (disposed) return;
        if (result.ok) {
          networkFailures = 0;
          retry(classifyAdvance(planned, result.game, result.retryAfterMs));
          return;
        }
        if (result.status === null) {
          networkFailures += 1;
          if (networkFailures >= RECONNECTING_AFTER_FAILURES) {
            setConnectionState(window.navigator.onLine ? "reconnecting" : "offline");
          }
        }
        retry({ kind: "failed", status: result.status });
      });
    }

    timer = window.setTimeout(fire, plan.delayMs);

    return () => {
      disposed = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [advanceTable, gameId, isSeated, turnDeadlineAt, nextHandAt, currentIsHuman, currentIsMine, myHumanRank]);

  /** Drops the table. Snapshots of it still in flight are ignored from here on. */
  const clearTable = () => {
    leftGameIdRef.current = game?.id ?? null;
    setGame(null);
  };
  const wasLeft = useCallback((id: string) => id === leftGameIdRef.current, []);

  return { game, ingest, refresh, clearTable, wasLeft, connectionState };
}
