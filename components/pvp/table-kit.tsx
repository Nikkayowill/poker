"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import clsx from "clsx";
import { Coins } from "lucide-react";
import { useAppShell } from "@/components/shell/app-shell";
import { selectSound } from "@/lib/audio/ui-sounds";
import { STAKES_TIERS, TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import type { PlayerProfile } from "@/lib/profile/types";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import { listenForSignals } from "@/lib/realtime/listen-for-signals";
import { browserSupabase } from "@/lib/supabase/browser-client";
import { createRequestSequence, type RequestSequence, type Versioned } from "@/lib/ui/request-sequence";

export const STAKE_QUICK_PICKS = [MIN_DUEL_STAKE, 1000, 5000, 10_000, 25_000] as const;

/** Safety net for a realtime socket that went stale without reporting an error. */
const BACKUP_POLL_MS = 15_000;

const DEFAULT_RETRY_AFTER_SECONDS = 5;

type ReplySource = "read" | "write" | "refused";

/** Lobby reads and writes for one staked game. `apply` returns true to ask for a fresh read after a write. */
export function useTableRequests<TData, TTable extends Versioned = Versioned>(
  lobbyUrl: string,
  apply: (data: Partial<TData>, source: ReplySource, admit: RequestSequence<TTable>["admit"]) => boolean | void,
  unreachable = "Could not reach the table. Check your connection.",
) {
  const { setProfile } = useAppShell();
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sequence] = useState(() => createRequestSequence<TTable>());
  const mounted = useRef(true);
  const pausedUntil = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = sequence.beginRead();
    if (!ticket) return;
    try {
      const response = await fetch(lobbyUrl, { cache: "no-store" });
      if (response.status === 429) {
        const header = Number(response.headers.get("Retry-After"));
        const seconds = Number.isFinite(header) && header > 0 ? header : DEFAULT_RETRY_AFTER_SECONDS;
        pausedUntil.current = Date.now() + seconds * 1000;
        return;
      }
      const data = (await response.json()) as Partial<TData> & { profile?: PlayerProfile };
      if (!mounted.current || !sequence.acceptRead(ticket) || !response.ok) return;
      if (data.profile) setProfile(data.profile);
      apply(data, "read", sequence.admit);
    } catch {
      // A dropped poll is not worth a banner; the next one is seconds away.
    } finally {
      if (mounted.current) setLoaded(true);
    }
  }, [apply, lobbyUrl, sequence, setProfile]);

  const send = useCallback(async (url: string, body: unknown) => {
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
      const data = (await response.json()) as Partial<TData> & { profile?: PlayerProfile; error?: string };
      if (!mounted.current) return;
      if (data.profile) setProfile(data.profile);
      if (!response.ok) setError(data.error ?? "That did not go through.");
      reread = apply(data, response.ok ? "write" : "refused", sequence.admit) === true;
    } catch {
      if (mounted.current) setError(unreachable);
    } finally {
      done();
      if (mounted.current) setBusy(false);
    }
    if (reread && mounted.current) void refresh();
  }, [apply, refresh, sequence, setProfile, unreachable]);

  useEffect(() => {
    mounted.current = true;
    const first = window.setTimeout(() => void refresh(), 0);
    return () => {
      mounted.current = false;
      window.clearTimeout(first);
    };
  }, [refresh]);

  return { loaded, busy, error, setError, refresh, send, pausedUntil };
}

/** Rereads on a realtime ping, on return to the tab and on a slow backup poll, honouring Retry-After. */
export function useBackedUpInvalidations(
  channelName: string | null,
  event: string,
  refresh: () => Promise<unknown>,
  pausedUntil: RefObject<number>,
) {
  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase || !channelName) return;

    const resyncOnReturn = () => {
      if (!document.hidden && Date.now() >= pausedUntil.current) void refresh();
    };
    document.addEventListener("visibilitychange", resyncOnReturn);

    let running = false;
    let queued = false;
    const refreshLatest = () => {
      if (document.hidden || Date.now() < pausedUntil.current) return;
      if (running) {
        queued = true;
        return;
      }
      running = true;
      queued = false;
      void refresh().finally(() => {
        running = false;
        if (queued) refreshLatest();
      });
    };

    const stopListening = listenForSignals({ supabase, channelName, event, onSignal: refreshLatest });
    const backupTimer = window.setInterval(refreshLatest, BACKUP_POLL_MS);

    return () => {
      window.clearInterval(backupTimer);
      document.removeEventListener("visibilitychange", resyncOnReturn);
      stopListening();
    };
  }, [channelName, event, pausedUntil, refresh]);
}

export function spendableGold(profile: PlayerProfile | null): number {
  return profile?.unlimitedGold ? Infinity : profile?.goldBalance ?? 0;
}

export function TableShellFrame({
  className,
  back,
  error,
  onDismissError,
  children,
}: {
  className?: string;
  back: ReactNode;
  error: string | null;
  onDismissError: () => void;
  children: ReactNode;
}) {
  const { profile } = useAppShell();
  return (
    <main className={clsx("duel-shell", className)}>
      <header className="floor-bar">
        {back}
        <span className="gold-balance floor-wallet">
          <Coins size={13} aria-hidden="true" />
          {/* A null profile means "not known yet", never zero. */}
          <strong>{profile ? (profile.unlimitedGold ? "Unlimited" : profile.goldBalance.toLocaleString()) : "—"}</strong>
        </span>
      </header>

      {error && (
        <div className="duel-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onDismissError} aria-label="Dismiss">×</button>
        </div>
      )}

      {children}
    </main>
  );
}

export function TierPicker({
  tier,
  balance,
  onTier,
}: {
  tier: StakesTier;
  balance: number;
  onTier: (tier: StakesTier) => void;
}) {
  return (
    <div className="tier-grid">
      {STAKES_TIERS.map((candidate) => {
        const config = TIER_CONFIG[candidate];
        const affordable = balance >= config.minBuyIn;
        return (
          <button
            type="button"
            key={candidate}
            className={clsx("tier-card", tier === candidate && "selected", !affordable && "unaffordable")}
            disabled={!affordable}
            onClick={() => { selectSound(); onTier(candidate); }}
          >
            <strong>{config.label}</strong>
            <span>{config.smallBlind} / {config.bigBlind} blinds</span>
            <small>{affordable ? `${config.minBuyIn.toLocaleString()} Gold entry` : `Need ${config.minBuyIn.toLocaleString()} Gold`}</small>
          </button>
        );
      })}
    </div>
  );
}

export function OpenTableList({
  tables,
  loaded,
  busy,
  balance,
  onJoin,
}: {
  tables: { id: string; hostName: string; price: number; seatedCount: number; maxSeats: number; tierLabel?: string }[];
  loaded: boolean;
  busy: boolean;
  balance: number;
  onJoin: (id: string) => void;
}) {
  return (
    <section className="duel-panel">
      <h2 className="floor-section-head">Open tables</h2>
      {tables.length === 0 ? (
        <p className="duel-empty">{loaded ? "No tables open right now. Open one and others can join." : "Looking…"}</p>
      ) : (
        <ul className="duel-challenge-list">
          {tables.map((t) => {
            const full = t.seatedCount >= t.maxSeats;
            return (
              <li key={t.id} className="duel-challenge crib-open-table">
                <span className="duel-challenge-identity">
                  <strong>{t.hostName}&rsquo;s table</strong>
                  <small>{t.seatedCount} of {t.maxSeats} seated{t.tierLabel && ` · ${t.tierLabel}`}</small>
                </span>
                <span className="duel-challenge-stake">{t.price.toLocaleString()}</span>
                <button
                  type="button"
                  className="floor-play"
                  disabled={busy || balance < t.price || full}
                  onClick={() => onJoin(t.id)}
                >
                  {full ? "Full" : balance < t.price ? "Low Gold" : "Join"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

interface SeatPlayer {
  profileId: string;
  displayName: string;
  initials: string;
  accent: string;
}

export function PlayerAvatar({ player }: { player: Pick<SeatPlayer, "initials" | "accent"> }) {
  return (
    <span className="duel-avatar" style={{ background: player.accent }} aria-hidden="true">
      {player.initials}
    </span>
  );
}

export function PlayerIdentity({ player, label }: { player: SeatPlayer; label: string }) {
  return (
    <>
      <PlayerAvatar player={player} />
      <span className="duel-player-identity">
        <strong>{player.displayName}</strong>
        <small>{label}</small>
      </span>
    </>
  );
}

export function WaitingSeats({
  table,
  maxSeats,
  guestLabel,
}: {
  table: { hostId: string; players: (SeatPlayer & { seat: number })[] };
  maxSeats: number;
  guestLabel: (seat: number) => string;
}) {
  return (
    <ol className="crib-seats" aria-label="Seated players">
      {Array.from({ length: maxSeats }, (_, seat) => {
        const player = table.players.find((p) => p.seat === seat);
        return (
          <li key={seat} className={clsx("crib-seat", !player && "crib-seat-open")}>
            {player
              ? <PlayerIdentity player={player} label={player.profileId === table.hostId ? "Host" : guestLabel(seat)} />
              : <span className="crib-seat-empty">Open seat</span>}
          </li>
        );
      })}
    </ol>
  );
}
