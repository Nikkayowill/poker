"use client";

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

import { dailyGoldState } from "@/lib/profile/daily-gold";
import {
  browserSessionStorage,
  clearPendingFriendInvite,
  readPendingFriendInvite,
  writePendingFriendInvite,
} from "@/lib/profile/session-continuity";
import { useAccountSession } from "@/components/app/use-account-session";
import { useTableSync } from "@/components/app/use-table-sync";
import { useStoredPreference } from "@/components/use-stored-preference";
import { useAppShell } from "@/components/shell/app-shell";
import { useHidePurchases } from "@/components/shell/browser-only";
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
import { useLandscape, usePhoneViewport } from "@/components/use-media-query";

import { TableLoadingSplash } from "@/components/table/table-loading-splash";
import { useTableReactions } from "@/lib/game/use-table-reactions";
import { hasStackAcresReturn, keepStackAcresReturn, stackAcresReturnHref } from "@/lib/stackacres-return";

const PokerTable = dynamic(
  () => import("@/components/table/poker-table").then((module) => module.PokerTable),
  { ssr: false },
);

const NOTICE_VISIBLE_MS = 6_000;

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
  const { profile, setProfile, profileLoading, loadProfile, profileError, entryComplete } = useAppShell();
  const { game, ingest, refresh, clearTable, wasLeft, connectionState } = useTableSync(setProfile);
  const gameId = game?.id;
  const [optimisticGame, addOptimisticAction] = useOptimistic(game, applyOptimisticAction);
  const [, startActionTransition] = useTransition();
  const [armedPreAction, setArmedPreAction] = useState<PreActionType | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cashOutNotice, setCashOutNotice] = useState<number | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const tableParam = useSyncExternalStore(subscribeToHistory, readTableParam, readNoTableParam);
  const fromStackAcres = useSyncExternalStore(subscribeToHistory, readStackAcresReturn, readNoStackAcresReturn);
  const [deepLinkSettled, setDeepLinkSettled] = useState<string | null>(null);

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

  const [navShowing, setNavShowing] = useState(false);
  const [savePromptDismissed, setSavePromptDismissed] = useState(false);
  const showSavePromptAgain = useCallback(() => setSavePromptDismissed(false), []);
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
  useEffect(() => {
    if (!error || !gameId) return;
    const timer = window.setTimeout(() => setError(null), TABLE_ERROR_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [error, gameId]);
  const mySeatId = game?.seats.find((seat) => seat.isMine)?.id ?? null;
  const { reactions, sendReaction, onCooldown: reactionCooldown } =
    useTableReactions(gameId ?? null, mySeatId);
  const previousGameRef = useRef<GameSnapshot | null>(null);
  const wasSeatedRef = useRef(false);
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
    if (game) retireFirstRunStrip();
  }, [game]);

  const joinByCode = useCallback(async (code: string, name?: string) => {
    const ask = async () => {
      const response = await fetch("/api/games/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, name }),
      });
      return { response, data: await response.json() };
    };
    let { response, data } = await ask();
    // Every open seat can be in the current hand for a few seconds.
    for (let tries = 0; data.handInPlay && tries < 10; tries += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 4_000));
      ({ response, data } = await ask());
    }
    if (!response.ok) throw new Error(data.error ?? "Could not join that table.");
    ingest(data);
    window.history.replaceState({}, "", keepStackAcresReturn(`/?table=${data.game.id}`, window.location.search));
  }, [ingest]);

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
          if (wasLeft(data.game.id)) return;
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
        if (!wasLeft(data.game.id)) ingest(data);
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
    clearTable();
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

  const {
    authReady,
    signInPending,
    rememberSession,
    setRememberSession,
    restoreConflict,
    signIn,
    signInWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    continueWithAccount,
    continueAsGuest,
    signOut,
    confirmRestoreConflict,
    cancelRestoreConflict,
  } = useAccountSession({
    setError,
    setAuthNotice,
    setProfile,
    loadProfile,
    profileLoading,
    onAccountLinked: showSavePromptAgain,
    onSigningOut: clearTable,
  });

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
          {fromStackAcres && <a className="sa-return-lounge" href={stackAcresReturnHref(window.location.search)}>← Return to Lounge</a>}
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
