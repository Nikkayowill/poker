"use client";

import type { RealtimeChannel, Session } from "@supabase/supabase-js";
import {
  useCallback,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import dynamic from "next/dynamic";
import type { GameSnapshot, PlayerAction, PreActionType } from "@/lib/game/types";
import { applyOptimisticAction } from "@/lib/game/optimistic-action";
import { canResubmitStaleAction } from "@/lib/game/stale-action";
import type { StakesTier } from "@/lib/game/tiers";
import { accountsEnabled, authClient } from "@/lib/auth/client";
import { oauthCallbackUrl, passwordResetCallbackUrl } from "@/lib/auth/oauth-redirect";
import { reportOAuthStart, reportStrayAuthCode } from "@/lib/auth/oauth-diagnostics";
import {
  browserSupabase,
  readRememberAuthSession,
  setRememberAuthSession,
} from "@/lib/supabase/browser-client";
import {
  classifyAdvance,
  planAdvanceRetry,
  planTurnClock,
  type AdvanceOutcome,
  type TurnClockInput,
} from "@/lib/game/turn-clock";
import {
  TABLE_STATE_CHANGED,
  parseTableStateChanged,
  tableChannelName,
} from "@/lib/game/table-channel";
import type { PlayerProfile } from "@/lib/profile/types";
import { dailyGoldState } from "@/lib/profile/daily-gold";
import {
  browserSessionStorage,
  clearPendingFriendInvite,
  clearSessionContinuity,
  markAccountLinkAnnounced,
  markEntryOpened,
  SESSION_ENTRY_OPENED_KEY,
  readPendingFriendInvite,
  shouldAnnounceAccountLink,
  writePendingFriendInvite,
} from "@/lib/profile/session-continuity";
import { useStoredPreference } from "@/components/use-stored-preference";
import { useAppShell } from "@/components/shell/app-shell";
import { browserPlatform, useHidePurchases } from "@/components/shell/browser-only";
import { playSound, primeTableSounds } from "@/lib/audio/sound-effects";
import { gameOnSound } from "@/lib/audio/ui-sounds";
import {
  BET_STYLE_STORAGE_KEY,
  DEFAULT_BET_STYLE,
  nextBetStyle,
  normalizeBetStyle,
  type BetAnimationStyle,
} from "@/lib/scene/bet-style";
import { parseStackInBigBlinds, STACK_DISPLAY_STORAGE_KEY } from "@/lib/scene/stack-display";
import { tableSounds } from "@/lib/audio/table-sounds";
import { Bell, BellOff, Coins, Gift, Layers, LogIn, LogOut, Music2, Settings2, Trophy } from "lucide-react";
import {
  disablePushOnThisDevice,
  isSubscribedOnThisDevice,
  pushPermissionState,
  requestPushPermissionAndSubscribe,
} from "@/lib/push/client";
import { Lobby } from "@/components/lobby/lobby";
import { retireFirstRunStrip } from "@/components/lobby/first-run-strip";
import { StackChipsLogo } from "@/components/brand/stackchips-logo";
import { ProfileModal } from "@/components/profile/profile-modal";
import { Menu, type MenuItem } from "@/components/nav/menu";
import { DonateButton } from "@/components/nav/donate-button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import type { JoinedTable } from "@/components/social/use-table-invites";
import { NotificationToast } from "@/components/notifications/notification-toast";
import { TierUpPopup } from "@/components/profile/tier-up-popup";
import { useNotifications } from "@/lib/notifications/use-notifications";
import { GoldBadge } from "@/components/profile/gold-badge";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { RestoreConflictModal } from "@/components/auth/restore-conflict-modal";
import { RoomCreatedModal } from "@/components/table/room-created-modal";
import { useLandscape, useTightLandscape, usePhoneViewport } from "@/components/use-media-query";
import type { ConnectionState } from "@/components/table/poker-table";
import { TableLoadingSplash } from "@/components/table/table-loading-splash";
import { useTableReactions } from "@/lib/game/use-table-reactions";
import { hasStackAcresReturn, keepStackAcresReturn } from "@/lib/stackacres-return";

const PokerTable = dynamic(
  () => import("@/components/table/poker-table").then((module) => module.PokerTable),
  { ssr: false },
);

const NOTICE_VISIBLE_MS = 6_000;

const MAX_REFRESH_RETRIES = 4;
const REFRESH_RETRY_BASE_MS = 250;
const REFRESH_RETRY_MAX_MS = 2_000;
const RECONNECTING_AFTER_FAILURES = 2;
const MAX_CATCH_UP_REFRESHES = 3;
const TABLE_ERROR_VISIBLE_MS = 4_000;

function subscribeToHistory(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}
const readTableParam = () => new URLSearchParams(window.location.search).get("table");
const readStackAcresReturn = () => hasStackAcresReturn(window.location.search);
const readNoStackAcresReturn = () => false;
const readNoTableParam = () => null;

export function PokerApp() {
  const [game, setGame] = useState<GameSnapshot | null>(null);
  const [optimisticGame, addOptimisticAction] = useOptimistic(game, applyOptimisticAction);
  const [, startActionTransition] = useTransition();
  const [armedPreAction, setArmedPreAction] = useState<PreActionType | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connected");
  const [cashOutNotice, setCashOutNotice] = useState<number | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(!accountsEnabled());
  const [restoreConflict, setRestoreConflict] = useState(false);
  const tableParam = useSyncExternalStore(subscribeToHistory, readTableParam, readNoTableParam);
  const fromStackAcres = useSyncExternalStore(subscribeToHistory, readStackAcresReturn, readNoStackAcresReturn);
  const [deepLinkSettled, setDeepLinkSettled] = useState<string | null>(null);

  const { profile, setProfile, profileLoading, loadProfile, profileError, entryComplete } = useAppShell();

  useEffect(() => {
    if (cashOutNotice === null) return;
    const timer = window.setTimeout(() => setCashOutNotice(null), NOTICE_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [cashOutNotice]);

  useEffect(() => {
    if (authNotice === null) return;
    const timer = window.setTimeout(() => setAuthNotice(null), NOTICE_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [authNotice]);

  const [rememberSession, setRememberSession] = useState(true);
  const [signInPending, setSignInPending] = useState(false);
  const [navShowing, setNavShowing] = useState(false);
  const [savePromptDismissed, setSavePromptDismissed] = useState(false);
  const { soundEnabled, toggleSound, musicEnabled, toggleMenuMusic, setImmersive } = useAppShell();
  const [betStyle, setBetStyleState] = useStoredPreference<BetAnimationStyle>({
    key: BET_STYLE_STORAGE_KEY,
    fallback: DEFAULT_BET_STYLE,
    parse: normalizeBetStyle,
  });
  const [stackInBigBlinds, setStackInBigBlindsState] = useStoredPreference<boolean>({
    key: STACK_DISPLAY_STORAGE_KEY,
    fallback: false,
    parse: parseStackInBigBlinds,
  });
  const landscape = useLandscape();
  const tightLandscape = useTightLandscape();
  const phoneViewport = usePhoneViewport();

  useEffect(() => {
    const scrollers = Array.from(
      document.querySelectorAll<HTMLElement>('.account-entry-page, .lobby-hub, .mshell-pane'),
    );
    if (scrollers.length === 0) return;

    const previousTops = new WeakMap<HTMLElement, number>();
    const onScroll = (event: Event) => {
      const scroller = event.currentTarget as HTMLElement;
      const currentTop = scroller.scrollTop;
      const previousTop = previousTops.get(scroller) ?? currentTop;
      setNavShowing(currentTop > 8 && currentTop < previousTop);
      previousTops.set(scroller, currentTop);
    };

    for (const scroller of scrollers) {
      previousTops.set(scroller, scroller.scrollTop);
      scroller.addEventListener('scroll', onScroll, { passive: true });
    }
    return () => {
      for (const scroller of scrollers) scroller.removeEventListener('scroll', onScroll);
    };
  }, [entryComplete, game, phoneViewport]);
  const [claimingGold, setClaimingGold] = useState(false);
  const [goldFlash, setGoldFlash] = useState(false);
  // Set only by hostPrivate, cleared on dismiss: the share sheet is a
  // one-shot moment right after creating a room, not table state.
  const [createdRoomCode, setCreatedRoomCode] = useState<string | null>(null);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const refreshPushState = useCallback(async () => {
    const subscribed = await isSubscribedOnThisDevice();
    setPushSubscribed(subscribed);
    setPushPermission(pushPermissionState());
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void refreshPushState(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshPushState, profile?.id]);
  const togglePushNotifications = () => {
    const action = pushSubscribed ? disablePushOnThisDevice() : requestPushPermissionAndSubscribe();
    void action.then(refreshPushState);
  };
  const gameId = game?.id;
  useEffect(() => {
    if (!error || !gameId) return;
    const timer = window.setTimeout(() => setError(null), TABLE_ERROR_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [error, gameId]);
  const mySeatId = game?.seats.find((seat) => seat.isMine)?.id ?? null;
  const { reactions, sendReaction, onCooldown: reactionCooldown } =
    useTableReactions(gameId ?? null, mySeatId);
  const gameVersionRef = useRef(game?.version ?? 0);
  const previousGameRef = useRef<GameSnapshot | null>(null);
  const wasSeatedRef = useRef(false);
  const linkedAccountIdRef = useRef<string | null>(null);
  const accountLinkPromiseRef = useRef<Promise<boolean> | null>(null);
  // The table `leave()` last cleared. Requests already in flight for it still resolve afterwards, and their
  // snapshots would put the player back at a table they left.
  const leftGameIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setRememberSession(readRememberAuthSession()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const cycleBetStyle = useCallback(() => {
    setBetStyleState(nextBetStyle);
  }, [setBetStyleState]);

  const toggleStackInBigBlinds = useCallback(() => {
    setStackInBigBlindsState((current) => !current);
  }, [setStackInBigBlindsState]);

  const claimDailyGold = useCallback(async () => {
    if (claimingGold) return;
    setClaimingGold(true);
    try {
      const response = await fetch("/api/profile/gold/claim", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not claim your daily Gold.");
      setProfile(data.profile);
      setGoldFlash(true);
      window.setTimeout(() => setGoldFlash(false), 900);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not claim your daily Gold.");
    } finally {
      setClaimingGold(false);
    }
  }, [claimingGold, setProfile]);

  useEffect(() => {
    setImmersive(Boolean(game));
  }, [game, setImmersive]);

  useEffect(() => {
    if (game) return;
    const warm = () => { void import("@/components/table/poker-table"); };
    const idle = window.requestIdleCallback;
    if (idle) {
      const handle = idle(warm, { timeout: 4_000 });
      return () => window.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(warm, 1_500);
    return () => window.clearTimeout(timer);
  }, [game]);

  useEffect(() => {
    const previous = previousGameRef.current;
    previousGameRef.current = game;
    for (const effect of tableSounds(previous, game)) playSound(effect);
  }, [game]);

  /**
   * Edge-triggered: `game` changes identity on every poll and action, so a level trigger would replay this dozens
   * of times a hand.
   */
  useEffect(() => {
    const seated = Boolean(game);
    const was = wasSeatedRef.current;
    wasSeatedRef.current = seated;
    if (!seated || was) return;
    gameOnSound();
    primeTableSounds();
  }, [game]);
  useEffect(() => {
    gameVersionRef.current = game?.version ?? 0;
  }, [game?.version]);

  useEffect(() => {
    if (game) retireFirstRunStrip();
  }, [game]);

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

  const joinByCode = useCallback(async (code: string, name?: string) => {
    const response = await fetch("/api/games/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not join that table.");
    ingest(data);
    window.history.replaceState({}, "", keepStackAcresReturn(`/?table=${data.game.id}`, window.location.search));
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
    if (!entryComplete) return;
    const params = new URLSearchParams(window.location.search);
    const tableId = params.get("table");
    const code = params.get("code");
    if (!tableId && !code) return;
    const timer = window.setTimeout(() => {
      const opened = tableId ? refresh(tableId, { force: true }) : joinByCode(code!);
      void opened
        .catch((caught) => {
          setError(caught instanceof Error ? caught.message : "Could not open that table.");
          window.history.replaceState({}, "", keepStackAcresReturn("/", window.location.search));
        })
        .finally(() => {
          if (tableId) setDeepLinkSettled(tableId);
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [entryComplete, refresh, joinByCode]);

  const tournamentWinnerId = game?.tournament?.winnerProfileId ?? null;
  useEffect(() => {
    if (!tournamentWinnerId || !gameId) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("table") !== gameId) return;
    window.history.replaceState({}, "", keepStackAcresReturn("/", window.location.search));
  }, [tournamentWinnerId, gameId]);

  const redeemFriendInvite = useCallback(async (code: string) => {
    try {
      const response = await fetch("/api/friends/invite-code/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await response.json().catch(() => null)) as { status?: string; error?: string } | null;
      clearPendingFriendInvite(browserSessionStorage());
      if (!response.ok) {
        setAuthNotice(data?.error ?? "Could not add that friend.");
        return;
      }
      switch (data?.status) {
        case "friended": setAuthNotice("Friend added."); break;
        case "already_friends": setAuthNotice("You're already friends."); break;
        case "self": setAuthNotice("That's your own invite link."); break;
        case "blocked": setAuthNotice("That player can't be friended right now."); break;
        default: break;
      }
    } catch {
      setAuthNotice("Could not add that friend.");
    }
  }, []);

  useEffect(() => {
    if (!entryComplete || profileLoading) return;
    const params = new URLSearchParams(window.location.search);
    const friendCode = params.get("friend");
    if (!friendCode) return;
    window.history.replaceState({}, "", window.location.pathname);

    const isRegistered = profile?.isRegistered;
    const timer = window.setTimeout(() => {
      if (!isRegistered) {
        writePendingFriendInvite(browserSessionStorage(), friendCode);
        setAuthNotice("Sign in to accept that friend invite.");
        return;
      }
      void redeemFriendInvite(friendCode);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [entryComplete, profileLoading, profile?.isRegistered, redeemFriendInvite]);

  useEffect(() => {
    if (!profile?.isRegistered) return;
    const code = readPendingFriendInvite(browserSessionStorage());
    if (!code) return;
    const timer = window.setTimeout(() => void redeemFriendInvite(code), 0);
    return () => window.clearTimeout(timer);
  }, [profile?.isRegistered, redeemFriendInvite]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const sessionId = params.get("session_id");
    if (payment !== "success" || !sessionId) return;
    const timer = window.setTimeout(() => {
      void fetch(`/api/stripe/checkout-session/verify?session_id=${encodeURIComponent(sessionId)}`, {
        cache: "no-store",
      })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Could not verify the payment.");
          if (data.profile) setProfile(data.profile);
          setAuthNotice(data.paid ? "Payment received — your rebuy Gold is ready." : "Payment is still processing.");
        })
        .catch((caught) => setError(caught instanceof Error ? caught.message : "Could not verify the payment."))
        .finally(() => {
          params.delete("payment");
          params.delete("session_id");
          const query = params.toString();
          window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [setProfile]);

  /** The load above never creates a profile, so a brand-new browser gets one here once it enters the lobby. */
  useEffect(() => {
    if (!entryComplete || profile || profileLoading) return;
    let active = true;
    void fetch("/api/profile", { method: "POST" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not start your profile.");
        if (!active) return;
        setProfile(data.profile);
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : "Could not start your profile.");
      });
    return () => {
      active = false;
    };
  }, [entryComplete, profile, profileLoading, setProfile]);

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

  const quickPlay = async (name: string, tier: StakesTier, buyIn: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/games/quick-play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tier, buyIn }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not find you a table.");
      ingest(data);
      window.history.pushState({}, "", keepStackAcresReturn(`/?table=${data.game.id}`, window.location.search));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not find you a table.");
    } finally {
      setLoading(false);
    }
  };

  const hostPrivate = async (name: string, tier: StakesTier, buyIn: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, isPrivate: true, tier, buyIn }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not host a table.");
      ingest(data);
      if (data.game?.roomCode) setCreatedRoomCode(data.game.roomCode);
      window.history.pushState({}, "", keepStackAcresReturn(`/?table=${data.game.id}`, window.location.search));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not host a table.");
    } finally {
      setLoading(false);
    }
  };

  const joinWithCode = async (name: string, code: string) => {
    setLoading(true);
    setError(null);
    try {
      await joinByCode(code, name);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not join that table.");
    } finally {
      setLoading(false);
    }
  };

  const openJoinedTable = useCallback((table: JoinedTable) => {
    ingest(table);
    window.history.pushState({}, "", keepStackAcresReturn(`/?table=${table.game.id}`, window.location.search));
  }, [ingest]);

  const act = (action: PlayerAction) => {
    if (!game || loading) return;
    const actionSound: Partial<Record<PlayerAction["type"], Parameters<typeof playSound>[0]>> = {
      fold: "fold",
      check: "check",
      call: "call",
      raise: "raise",
      "all-in": "all-in",
      "next-hand": "ui",
      "leave-seat": "ui",
      rebuy: "ui",
    };
    const effect = actionSound[action.type];
    if (effect) playSound(effect);
    setLoading(true);
    setError(null);
    startActionTransition(async () => {
      addOptimisticAction(action);
      await sendAction(action);
    });
  };

  const sendAction = async (action: PlayerAction) => {
    if (!game) return;
    const base = game;
    let expectedVersion = base.version;
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const response = await fetch(`/api/games/${base.id}/actions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, expectedVersion }),
        });
        const data = await response.json();
        if (response.status === 409 && data?.stale && data?.game) {
          if (data.game.id === leftGameIdRef.current) return;
          if (attempt === 0 && canResubmitStaleAction(base, data.game, action)) {
            expectedVersion = data.game.version;
            continue;
          }
          ingest(data);
          if (action.type !== "rebuy" && data.game.legalActions) {
            setError("The table changed before that went through. Try again.");
          }
          return;
        }
        if (!response.ok) throw new Error(data.error ?? "That action was not accepted.");
        if (data.game.id !== leftGameIdRef.current) ingest(data);
        return;
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That action was not accepted.");
    } finally {
      setLoading(false);
    }
  };

  const armPreAction = (next: PreActionType | null) => setArmedPreAction(next);

  const myTurn = Boolean(game?.legalActions);
  const handledTurnRef = useRef(false);
  useEffect(() => {
    if (!myTurn) {
      handledTurnRef.current = false;
      return;
    }
    if (handledTurnRef.current) return;
    handledTurnRef.current = true;
    if (!armedPreAction) return;
    const timer = window.setTimeout(() => {
      const legal = game?.legalActions;
      setArmedPreAction(null);
      if (armedPreAction === "fold" && legal?.canFold) act({ type: "fold" });
      else if (armedPreAction === "check" && legal?.canCheck) act({ type: "check" });
      else if (armedPreAction === "call" && legal?.canCall) act({ type: "call" });
    }, 0);
    return () => window.clearTimeout(timer);
    // `game?.legalActions` and `act` are deliberately left out of the
    // dependency list: `myTurn` already captures the one transition this
    // effect cares about (see the comment above it), and including the
    // object/function themselves would only make it refire on every poll
    // through the turn without changing what it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, armedPreAction]);

  const handNumber = game?.handNumber;
  const handKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const handKey = gameId !== undefined && handNumber !== undefined ? `${gameId}:${handNumber}` : null;
    if (handKeyRef.current !== handKey) {
      handKeyRef.current = handKey;
      setArmedPreAction(null);
    }
  }, [gameId, handNumber]);

  const leave = () => {
    leftGameIdRef.current = game?.id ?? null;
    setGame(null);
    setError(null);
    window.history.replaceState({}, "", keepStackAcresReturn("/", window.location.search));
  };

  const leaveSeat = async () => {
    if (!game) return;
    const tableId = game.id;
    setLoading(true);
    // Drop the table before the round trip so the refresh poll cannot race the seat release.
    leave();
    try {
      const response = await fetch(`/api/games/${tableId}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "leave-seat" }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.profile) setProfile(data.profile);
      if (
        response.ok
        && typeof data?.cashedOut === "number"
        && data.cashedOut > 0
        && !data?.profile?.unlimitedGold
      ) {
        setCashOutNotice(data.cashedOut);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  const claimBackstop = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/profile/gold/backstop", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not top up your Gold.");
      setProfile(data.profile);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not top up your Gold.");
    } finally {
      setLoading(false);
    }
  };

  // The server reads Supabase's session cookie itself. For Google this repeats what the callback did;
  // linkAuthenticatedUser is idempotent.
  const linkAccount = useCallback(async (accountId: string) => {
    try {
      const response = await fetch("/api/auth/link", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save your progress.");
      setProfile(data.profile);
      setSavePromptDismissed(false);
      const storage = browserSessionStorage();
      if (shouldAnnounceAccountLink(storage, accountId)) {
        markAccountLinkAnnounced(storage, accountId);
        setAuthNotice(
          data.restored
            ? "Welcome back — your Gold, profile, and collection are ready."
            : "Progress secured — this profile now travels with your account.",
        );
      }
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your progress.");
      return false;
    } finally {
      setSignInPending(false);
    }
  }, [setProfile]);

  useEffect(() => {
    if (profileLoading) return;
    const client = authClient();
    if (!client) return;

    let active = true;
    const restore = async (session: Session | null) => {
      if (!active || !session?.access_token) {
        if (active) setAuthReady(true);
        return;
      }
      const accountId = session.user.id;
      if (linkedAccountIdRef.current === accountId) {
        if (accountLinkPromiseRef.current) await accountLinkPromiseRef.current;
        if (active) setAuthReady(true);
        return;
      }
      linkedAccountIdRef.current = accountId;
      const linkPromise = linkAccount(accountId);
      accountLinkPromiseRef.current = linkPromise;
      const linked = await linkPromise;
      if (accountLinkPromiseRef.current === linkPromise) accountLinkPromiseRef.current = null;
      if (!linked) linkedAccountIdRef.current = null;
      if (active) setAuthReady(true);
    };

    // getSession resolves the already-cached cookie/browser state without
    // changing layouts. Auth events use the same path for the OAuth return.
    void client.auth.getSession()
      .then(({ data }) => restore(data.session))
      .catch(() => {
        if (active) setAuthReady(true);
      });
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        linkedAccountIdRef.current = null;
        if (active) setAuthReady(true);
        return;
      }
      void restore(session);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [linkAccount, profileLoading]);

  /**
   * An authorization code landing here instead of /auth/callback came from a stale bundle or deployment. Report
   * it, and say so if it cannot be redeemed.
   */
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("code")) return;
    if (window.location.pathname !== "/") return;
    const client = authClient();
    if (!client) return;

    let active = true;
    const timer = window.setTimeout(() => {
      void client.auth.getSession().then(({ data }) => {
        if (!active) return;
        reportStrayAuthCode(Boolean(data.session));
        window.history.replaceState(null, "", window.location.pathname);
        if (!data.session) {
          setError("That sign-in link was for a different address. Please sign in again.");
        }
      });
    }, 2_000);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("authError")) return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(
      () => setError("Google sign-in could not be completed. Please try again."),
      0,
    );
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("resetError")) return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(
      () => setError("That password reset link is invalid or has expired. Please request a new one."),
      0,
    );
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("entered")) return;
    window.history.replaceState(null, "", window.location.pathname);
    markEntryOpened(browserSessionStorage());
  }, []);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("restoreConfirm")) return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(() => setRestoreConflict(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const signIn = async (): Promise<void> => {
    // Reopen email entry without clearing guest progress. Google OAuth
    // cannot run in an embedded WebView.
    if (browserPlatform() !== "web") {
      try {
        browserSessionStorage()?.removeItem(SESSION_ENTRY_OPENED_KEY);
        window.location.assign("/");
      } catch {
        setError("Could not open sign-in. Please reopen the app.");
      }
      return;
    }
    const client = authClient();
    if (!client) return;
    setError(null);
    setSignInPending(true);
    setRememberAuthSession(rememberSession);
    try {
      await applySessionPreference();
      const callbackUrl = oauthCallbackUrl();
      reportOAuthStart(callbackUrl);
      const { error: signInError } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });
      if (signInError) throw signInError;
    } catch (caught) {
      console.error(
        "Google OAuth sign-in failed:",
        caught instanceof Error ? caught.message : caught,
      );
      setSignInPending(false);
      setError("Could not open Google sign-in. Try again.");
    }
  };

  const signInWithEmail = async (email: string, password: string, captchaToken?: string) => {
    const client = authClient();
    if (!client) return;
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      const { error: signInError } = await client.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken },
      });
      if (signInError) throw signInError;
    } catch (caught) {
      setSignInPending(false);
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    }
  };

  const signUpWithEmail = async (email: string, password: string, captchaToken?: string) => {
    const client = authClient();
    if (!client) return;
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      const { data, error: signUpError } = await client.auth.signUp({
        email,
        password,
        options: { captchaToken },
      });
      if (signUpError) throw signUpError;
      if (!data.session) {
        setSignInPending(false);
        setAuthNotice("Check your email to confirm your account, then sign in.");
      }
    } catch (caught) {
      setSignInPending(false);
      setError(caught instanceof Error ? caught.message : "Could not create your account.");
    }
  };

  /** Never reveals whether an account exists for that email. */
  const requestPasswordReset = async (email: string, captchaToken?: string) => {
    const client = authClient();
    if (!client) return;
    try {
      const { error: resetRequestError } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: passwordResetCallbackUrl(),
        captchaToken,
      });
      if (resetRequestError) throw resetRequestError;
    } catch (caught) {
      console.error(
        "Password reset request failed:",
        caught instanceof Error ? caught.message : caught,
      );
      setError("Could not send a reset email right now. Please try again in a moment.");
    }
  };

  const applySessionPreference = async () => {
    setRememberAuthSession(rememberSession);
    const response = await fetch("/api/auth/session-preference", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ remember: rememberSession }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error ?? "Could not save your sign-in preference.");
  };

  const continueWithAccount = async () => {
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      markEntryOpened(browserSessionStorage());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the lobby.");
    } finally {
      setSignInPending(false);
    }
  };

  const signOut = async () => {
    setError(null);
    // The cookie is the credential the server trusts, so clear it along with the provider session.
    await authClient()?.auth.signOut().catch(() => {});
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
    leftGameIdRef.current = game?.id ?? null;
    setGame(null);
    linkedAccountIdRef.current = null;
    setProfile(null);
    clearSessionContinuity(browserSessionStorage());
    setAuthNotice("Signed out — you can keep playing as a guest on this browser.");
    await loadProfile().catch(() => {});
  };

  const continueAsGuest = async () => {
    setError(null);
    setSignInPending(true);
    try {
      await applySessionPreference();
      markEntryOpened(browserSessionStorage());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the lobby.");
    } finally {
      setSignInPending(false);
    }
  };

  const confirmRestoreConflict = async () => {
    setRestoreConflict(false);
    setSignInPending(true);
    try {
      const response = await fetch("/api/auth/link", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not sign in.");
      setProfile(data.profile);
      markEntryOpened(browserSessionStorage());
      const storage = browserSessionStorage();
      if (shouldAnnounceAccountLink(storage, data.profile.id)) {
        markAccountLinkAnnounced(storage, data.profile.id);
        setAuthNotice("Welcome back — your Gold, profile, and collection are ready.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setSignInPending(false);
    }
  };

  const cancelRestoreConflict = async () => {
    setRestoreConflict(false);
    await authClient()?.auth.signOut().catch(() => {});
  };

  const dailyGold = dailyGoldState(profile, new Date());
  const hidePurchases = useHidePurchases();

  const lobbyMenuItems: MenuItem[] = [
    ...(dailyGold === "ready" || dailyGold === "claimed"
      ? [
        ...(dailyGold === "ready" || dailyGold === "claimed"
          ? [{
            kind: "action" as const,
            label: dailyGold === "ready"
              ? (claimingGold ? "Claiming…" : "Claim daily Gold")
              : "Daily Gold claimed",
            onSelect: () => void claimDailyGold(),
            disabled: dailyGold === "claimed" || claimingGold,
            icon: <Gift size={15} />,
          }]
          : []),
        { kind: "separator" as const },
      ]
      : []),
    { kind: "link", label: "Collection", href: "/collection", icon: <Layers size={15} /> },
    ...(hidePurchases ? [] : [{ kind: "link" as const, label: "Buy Gold", href: gameId ? `/store/gold?table=${gameId}` : "/store/gold", icon: <Coins size={15} /> }]),
    { kind: "link", label: "Leaderboard", href: "/leaderboard", icon: <Trophy size={15} /> },
    { kind: "separator" },
    {
      kind: "action",
      label: musicEnabled ? "Menu music: On" : "Menu music: Off",
      onSelect: toggleMenuMusic,
      icon: <Music2 size={15} />,
    },
    { kind: "separator" },
    ...(profile?.isRegistered && pushPermission !== "unsupported"
      ? [{
        kind: "action" as const,
        label: pushPermission === "denied"
          ? "Notifications blocked — check browser settings"
          : pushSubscribed ? "Notifications: On" : "Turn on notifications",
        onSelect: togglePushNotifications,
        disabled: pushPermission === "denied",
        icon: pushSubscribed ? <Bell size={15} /> : <BellOff size={15} />,
      }]
      : []),
    ...(profile ? [{ kind: "action" as const, label: "Edit profile", onSelect: () => setProfileOpen(true), icon: <Settings2 size={15} /> }] : []),
    profile?.isRegistered
      ? { kind: "action", label: "Sign out", onSelect: () => void signOut(), icon: <LogOut size={15} /> }
      : { kind: "action", label: "Sign in", onSelect: () => void signIn(), icon: <LogIn size={15} /> },
  ];

  const { justArrived: notificationsArrived, clearArrived: clearNotificationsArrived } = useNotifications(profile?.id);

  /** Leaving the table while still seated cashes out first, so chips are never stranded. */
  const leaveTable = () => {
    if (game?.isSeated) {
      void leaveSeat();
      return;
    }
    leave();
  };

  const openingDeepLink = !game
    && entryComplete
    && tableParam !== null
    && deepLinkSettled !== tableParam;

  return (
    <div className="app-root">
      <NotificationToast queue={notificationsArrived} onQueued={clearNotificationsArrived} />
      <TierUpPopup profileId={profile?.id} goldBalance={profile?.goldBalance} />
      <div className="entry-sky app-entry-sky" aria-hidden="true">
        <span className="entry-orb" />
        <span className="entry-orb" />
        <span className="entry-orb" />
        <span className="entry-orb" />
        <span className="entry-orb" />
      </div>
      {!game && entryComplete && !openingDeepLink && (
        <header className={`lobby-header${navShowing ? " is-scrolling-up" : ""}`}>
          {fromStackAcres && <a className="sa-return-lounge" href="/games/stackacres?lounge=1">← Return to Lounge</a>}
          <div className="wordmark wordmark-mark-only">
            <StackChipsLogo className="header-logo" />
          </div>
          <div className="header-actions">
            {profile && (
              <GoldBadge profile={profile} claimable={dailyGold === "ready"} justClaimed={goldFlash} />
            )}
            {profile && <NotificationBell profileId={profile.id} />}
            <DonateButton />
            <Menu
              label="Open player menu"
              trigger={profile
                ? (
                  <span className="app-menu-profile-trigger">
                    <ProfileAvatar profile={{ ...profile, avatarCosmetic: profile.equipped.avatar2d }} />
                    <strong className="app-menu-player-name">{profile.displayName}</strong>
                  </span>
                )
                : <span className="app-menu-fallback"><Settings2 size={16} /></span>}
              items={lobbyMenuItems}
            />
          </div>
        </header>
      )}
      {game
        ? (
          <PokerTable
            game={optimisticGame ?? game}
            pending={loading}
            error={error ?? profileError}
            onAction={act}
            onLeave={leaveTable}
            onLeaveSeat={leaveSeat}
            profile={profile}
            onClaimBackstop={claimBackstop}
            onCustomize={() => setProfileOpen(true)}
            connectionState={connectionState}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            betStyle={betStyle}
            onCycleBetStyle={cycleBetStyle}
            stackInBigBlinds={stackInBigBlinds}
            onToggleStackInBigBlinds={toggleStackInBigBlinds}
            landscape={landscape}
            tightLandscape={tightLandscape}
            onSignIn={() => void signIn()}
            onSignOut={() => void signOut()}
            reactions={reactions}
            onSendReaction={sendReaction}
            reactionCooldown={reactionCooldown}
            armedPreAction={armedPreAction}
            onArmPreAction={armPreAction}
          />
        )
        : openingDeepLink
          ? <TableLoadingSplash active />
          : (
          /* No key on the profile: that remounted the whole hub on every profile write. */
          <Lobby
            profile={profile}
            onQuickPlay={quickPlay}
            onHostPrivate={hostPrivate}
            onJoinCode={joinWithCode}
            onJoinedTable={openJoinedTable}
            loading={loading}
            sessionReady={!profileLoading}
            error={error ?? profileError}
            cashOutNotice={cashOutNotice}
            onDismissCashOut={() => setCashOutNotice(null)}
            onClaimBackstop={claimBackstop}
            authNotice={authNotice}
            onDismissAuthNotice={() => setAuthNotice(null)}
            onSaveProgress={signIn}
            onEmailSignIn={(email, password, captchaToken) => void signInWithEmail(email, password, captchaToken)}
            onEmailSignUp={(email, password, captchaToken) => void signUpWithEmail(email, password, captchaToken)}
            onForgotPassword={(email, captchaToken) => void requestPasswordReset(email, captchaToken)}
            onDismissSaveProgress={() => setSavePromptDismissed(true)}
            savePromptDismissed={savePromptDismissed}
            entryComplete={entryComplete}
            authReady={authReady}
            signInPending={signInPending}
            rememberSession={rememberSession}
            onRememberSessionChange={setRememberSession}
            onContinueAccount={() => void continueWithAccount()}
            onContinueAsGuest={continueAsGuest}
            onSignOut={() => void signOut()}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            musicEnabled={musicEnabled}
            onToggleMenuMusic={toggleMenuMusic}
            betStyle={betStyle}
            onCycleBetStyle={cycleBetStyle}
            dailyGold={dailyGold}
            claimingGold={claimingGold}
            onClaimDailyGold={() => void claimDailyGold()}
            onEditProfile={() => setProfileOpen(true)}
            pushPermission={pushPermission}
            pushSubscribed={pushSubscribed}
            onTogglePushNotifications={togglePushNotifications}
          />
        )}
      {createdRoomCode && (
        <RoomCreatedModal code={createdRoomCode} onClose={() => setCreatedRoomCode(null)} />
      )}
      {restoreConflict && (
        <RestoreConflictModal
          onConfirm={() => void confirmRestoreConflict()}
          onCancel={() => void cancelRestoreConflict()}
        />
      )}
      {profileOpen && profile && (
        <ProfileModal
          profile={profile}
          onClose={() => setProfileOpen(false)}
          onSaved={setProfile}
        />
      )}
    </div>
  );
}
