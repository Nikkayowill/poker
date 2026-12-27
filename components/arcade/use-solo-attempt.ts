"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { useAppShell } from "@/components/shell/app-shell";
import type { PlayerProfile } from "@/lib/profile/types";
import { createRequestSequence, type Versioned } from "@/lib/ui/request-sequence";

export interface SoloRound extends Versioned {
  status: string;
  wager: number;
  payout: number;
  expiresAt?: string | null;
  timeLimitMs?: number;
  elapsedMs?: number;
}

interface SoloReply<T> {
  attempt?: T | null;
  /** The live board, sent back with a refusal. */
  round?: T;
  profile?: PlayerProfile;
  error?: string;
}

interface SoloOptions<T> {
  /** What the connection error says it could not reach. */
  place?: "table" | "board" | "word" | "game";
  /** Which live attempts tick and poll: every one, or only those with a deadline. */
  clock?: "always" | "deadline";
  pollMs?: number;
  tickMs?: number;
  /** Runs once per accepted snapshot. Must be stable. */
  onAdmit?: (next: T | null) => void;
}

const DEFAULT_RETRY_AFTER_SECONDS = 5;

/** Shows `value` for `ms`, then drops back to `idle`. */
export function useFlash<T>(idle: T, ms: number): [T, (value: T) => void] {
  const [value, setValue] = useState(idle);
  const [rest] = useState(idle);
  const timer = useRef<number | null>(null);
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  };
  useEffect(() => stop, []);
  const flash = useCallback((next: T) => {
    stop();
    setValue(next);
    timer.current = window.setTimeout(() => setValue(rest), ms);
  }, [ms, rest]);
  return [value, flash];
}

/** One solo game's attempt: the first read, the poll, start, resign and moves, with stale answers dropped. */
export function useSoloAttempt<T extends SoloRound>(api: string, options: SoloOptions<T> = {}) {
  const { place = "table", clock, pollMs = 3000, tickMs = 1000, onAdmit } = options;
  const { profile, setProfile, setImmersive } = useAppShell();
  const play = useArcadeSound({ gameSounds: true });
  const [attempt, setAttempt] = useState<T | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [sequence] = useState(() => createRequestSequence<T>());
  const sending = useRef(false);
  const mounted = useRef(true);
  const active = attempt?.status === "active";

  useEffect(() => {
    setImmersive(Boolean(attempt));
  }, [attempt, setImmersive]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const apply = useCallback((data: SoloReply<T>) => {
    if (data.profile) setProfile(data.profile);
    if (data.attempt === undefined || !sequence.admit(data.attempt)) return;
    onAdmit?.(data.attempt);
    setAttempt(data.attempt);
  }, [onAdmit, sequence, setProfile]);

  /** Resolves to the pause a 429 asked for, or null for the usual cadence. */
  const refresh = useCallback(async (): Promise<number | null> => {
    const ticket = sequence.beginRead();
    if (!ticket) return null;
    try {
      const response = await fetch(api, { cache: "no-store" });
      if (response.status === 429) {
        const seconds = Number(response.headers.get("Retry-After"));
        return (Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_AFTER_SECONDS) * 1000;
      }
      const data = (await response.json()) as SoloReply<T>;
      if (!mounted.current || !sequence.acceptRead(ticket)) return null;
      if (response.ok) apply(data);
    } catch {
      // A dropped poll is not worth a banner; the next one is seconds away.
    } finally {
      if (mounted.current) setLoaded(true);
    }
    return null;
  }, [api, apply, sequence]);

  /** Null when there was no answer to use: unmounted, or the network failed. */
  const post = useCallback(async (url: string, body: object): Promise<(SoloReply<T> & { ok: boolean }) | null> => {
    try {
      const response = await fetch(url, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const parsed = response.json();
      const data = (await (place === "table" ? parsed : parsed.catch(() => ({})))) as SoloReply<T>;
      if (!mounted.current) return null;
      apply(response.ok ? data : { attempt: data.round });
      if (!response.ok && !data.round) setError(data.error ?? "That did not go through.");
      return { ...data, ok: response.ok };
    } catch {
      if (mounted.current) setError(`Could not reach the ${place}. Check your connection.`);
      return null;
    }
  }, [apply, place]);

  const send = useCallback(async (url: string, body: object) => {
    sending.current = true;
    const done = sequence.beginWrite();
    setBusy(true);
    setError(null);
    const reply = await post(url, body);
    sending.current = false;
    done();
    if (mounted.current) setBusy(false);
    return reply;
  }, [post, sequence]);

  /** False if a start or resign is already out, so a double click sends one. */
  const start = (body: object): boolean => {
    if (sending.current) return false;
    void send(api, body);
    return true;
  };
  const resign = (): boolean => {
    if (sending.current) return false;
    void send(`${api}/actions`, { action: "resign" });
    return true;
  };

  /** One queued move, pinned to the newest version. Null once unmounted, so a queue stops. */
  const move = useCallback(async (body: object) => {
    if (!mounted.current) return null;
    return post(`${api}/actions`, { ...body, version: sequence.version() });
  }, [api, post, sequence]);

  // Deferred a tick, so the read does not set state inside the mounting commit.
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const clocked = active && (clock === "always" || (clock === "deadline" && Boolean(attempt?.expiresAt)));

  // Each poll is scheduled after the last one settles, so a slow answer can't stack them.
  useEffect(() => {
    if (!clocked) return;
    let cancelled = false;
    let timer = 0;
    const schedule = (ms: number) => {
      timer = window.setTimeout(() => {
        void refresh().then((pauseMs) => {
          if (!cancelled) schedule(pauseMs ?? pollMs);
        });
      }, ms);
    };
    schedule(pollMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [clocked, pollMs, refresh]);

  useEffect(() => {
    if (!clocked) return;
    const timer = window.setInterval(() => setNow(Date.now()), tickMs);
    return () => window.clearInterval(timer);
  }, [clocked, tickMs]);

  const deadline = attempt?.expiresAt ? Date.parse(attempt.expiresAt) : null;
  const limitMs = attempt?.timeLimitMs ?? 0;
  // Capped at the limit: the deadline is the server's clock and `now` is the browser's.
  const clockMs = !active
    ? Math.min(attempt?.elapsedMs ?? 0, limitMs)
    : deadline === null ? limitMs : Math.min(limitMs, Math.max(0, deadline - now));

  return {
    attempt, setAttempt, active, settled: attempt !== null && !active,
    profile, loaded, busy, error, setError, now, deadline, clockMs, play,
    sequence, isSending: () => sending.current, refresh, send, start, resign, move,
  };
}

export type Solo = Omit<ReturnType<typeof useSoloAttempt<SoloRound>>, "attempt" | "setAttempt" | "sequence"> & {
  attempt: SoloRound | null;
};
