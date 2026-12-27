"use client";

import { BrowserOnly } from "@/components/shell/browser-only";

/**
 * The phone lobby: panes on one horizontal track with a tab bar. Panes, not routes, because navigating away
 * unmounts PokerApp and refetches everything.
 */

import {
  FormEvent,
  PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  Bell,
  BellOff,
  ChevronRight,
  ClipboardList,
  Cloud,
  Coins,
  Gift,
  HelpCircle,
  Layers,
  Lock,
  LogOut,
  Medal,
  Music2,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import { betStyleLabel, type BetAnimationStyle } from "@/lib/scene/bet-style";
import type { PlayerProfile } from "@/lib/profile/types";
import type { DailyGoldState } from "@/lib/profile/daily-gold";
import { browserSessionStorage } from "@/lib/profile/session-continuity";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { ARCADE_GAMES, playRailGames, toArcadeWallet } from "@/lib/arcade/games";
import {
  beginSwipe,
  clampPage,
  settleSwipe,
  trackSwipe,
  type SwipeGesture,
} from "@/lib/ui/swipe-pager";
import { Leaderboard } from "@/components/leaderboard/leaderboard";
import { LOBBY_PANE_STORAGE_KEY, TAB_COUNT, TAB_LABELS, TabBar } from "@/components/shell/tab-bar";
import { SiteFooter } from "@/components/nav/site-footer";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { RankUpCard } from "@/components/profile/rank-up-card";
import { InstallPrompt } from "@/components/install-prompt";
import { LobbyNotices } from "./lobby-notices";
import { FirstRunStrip } from "./first-run-strip";
import { PlayRail } from "./play-rail";
import { AnteUpRail } from "./ante-up-rail";
import { RailGameCard } from "./rail-game-card";

const BASE_SETTLE_MS = 250;
/** Never so short it reads as a cut rather than a landing. */
const MIN_SETTLE_MS = 90;

function readStoredPage(): number {
  const store = browserSessionStorage();
  if (!store) return 0;
  try {
    return clampPage(Number.parseInt(store.getItem(LOBBY_PANE_STORAGE_KEY) ?? "", 10) || 0, TAB_COUNT);
  } catch {
    return 0;
  }
}

const HORIZONTAL_SCROLLER = ".leaderboard-game-tabs, .mshell-rail";

export function MobileShell({
  profile,
  loading,
  sessionReady,
  error,
  cashOutNotice,
  onDismissCashOut,
  authNotice,
  onDismissAuthNotice,
  showSavePrompt,
  onSaveProgress,
  onDismissSaveProgress,
  needsTopUp,
  onClaimBackstop,
  onOpenBuyIn,
  onHostPrivate,
  onJoinCode,
  onOpenFriends,
  onSignOut,
  soundEnabled,
  onToggleSound,
  musicEnabled,
  onToggleMenuMusic,
  betStyle,
  onCycleBetStyle,
  dailyGold,
  claimingGold,
  onClaimDailyGold,
  onEditProfile,
  pushPermission,
  pushSubscribed,
  onTogglePushNotifications,
}: {
  profile: PlayerProfile;
  loading: boolean;
  sessionReady: boolean;
  error: string | null;
  cashOutNotice: number | null;
  onDismissCashOut: () => void;
  authNotice: string | null;
  onDismissAuthNotice: () => void;
  showSavePrompt: boolean;
  onSaveProgress: () => void;
  onDismissSaveProgress: () => void;
  needsTopUp: boolean;
  onClaimBackstop: () => void;
  onOpenBuyIn: () => void;
  onHostPrivate: () => void;
  onJoinCode: (code: string) => void;
  onOpenFriends: () => void;
  onSignOut: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  musicEnabled: boolean;
  onToggleMenuMusic: () => void;
  betStyle: BetAnimationStyle;
  onCycleBetStyle: () => void;
  dailyGold: DailyGoldState | null;
  claimingGold: boolean;
  onClaimDailyGold: () => void;
  onEditProfile: () => void;
  pushPermission: NotificationPermission | "unsupported";
  pushSubscribed: boolean;
  onTogglePushNotifications: () => void;
}) {
  // Lazy, and safe to touch storage in: `usePhoneViewport` reports false on
  // the server, so this component only ever mounts on the client.
  const [page, setPage] = useState(readStoredPage);
  /** Live drag distance in px. Null whenever no horizontal drag is in flight. */
  const [drag, setDrag] = useState<number | null>(null);
  const gestureRef = useRef<SwipeGesture | null>(null);
  /** Signed px/ms at the most recent pointer move, read once on release. */
  const velocityRef = useRef(0);
  const [settleMs, setSettleMs] = useState(BASE_SETTLE_MS);
  /* True only while the track slides. Painting every pane on a permanently promoted layer left panes blank
     or frozen in the installed iOS app. */
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (!moving || drag !== null) return;
    // A frame past the transition, so the landing frame is never cut short.
    const timer = window.setTimeout(() => setMoving(false), settleMs + 50);
    return () => window.clearTimeout(timer);
  }, [moving, drag, page, settleMs]);

  useEffect(() => {
    try {
      browserSessionStorage()?.setItem(LOBBY_PANE_STORAGE_KEY, String(page));
    } catch {
    }
  }, [page]);

  /* Mounted panes run their effects, so a pane loads only once it has been reached, or it would race the
     visible pane for the connection. */
  const [reached, setReached] = useState<readonly boolean[]>(
    () => TAB_LABELS.map((_, index) => index === page),
  );
  const reach = useCallback((...indexes: number[]) => {
    setReached((current) => {
      if (indexes.every((index) => current[index] ?? true)) return current;
      const next = [...current];
      for (const index of indexes) if (next[index] !== undefined) next[index] = true;
      return next;
    });
  }, []);

  const goTo = useCallback((next: number) => {
    const target = clampPage(next, TAB_COUNT);
    reach(target);
    setSettleMs(BASE_SETTLE_MS);
    if (target !== page) {
      selectSound();
      setMoving(true);
      setPage(target);
    }
    setDrag(null);
  }, [page, reach]);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.buttons !== 1) return;
    if (event.target instanceof Element && event.target.closest(HORIZONTAL_SCROLLER)) return;
    reach(page - 1, page + 1);
    velocityRef.current = 0;
    gestureRef.current = beginSwipe(
      event.clientX,
      event.clientY,
      event.currentTarget.clientWidth,
      event.timeStamp,
    );
  }, [page, reach]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const move = trackSwipe(gesture, event.clientX, event.clientY, page, TAB_COUNT, event.timeStamp);
    velocityRef.current = move.velocity;
    if (gesture.axis !== "horizontal" && move.gesture.axis === "horizontal") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setMoving(true);
    }
    gestureRef.current = move.gesture;
    setDrag(move.offset);
  }, [page]);

  const endGesture = useCallback(() => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture) return;
    const offsetAtRelease = drag ?? 0;
    const settled = settleSwipe(gesture, offsetAtRelease, page, TAB_COUNT, velocityRef.current);
    const remainingPx = Math.abs((settled - page) * gesture.width + offsetAtRelease);
    setSettleMs(Math.max(
      MIN_SETTLE_MS,
      Math.round((remainingPx / gesture.width) * BASE_SETTLE_MS),
    ));
    setDrag(null);
    if (settled !== page) {
      selectSound();
      setPage(settled);
    }
  }, [drag, page]);

  const offset = drag ?? 0;
  const paneClass = (index: number) =>
    `mshell-pane${index !== page && !moving ? " mshell-pane-parked" : ""}`;

  return (
    <div className="mshell">
      <div
        className="mshell-viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
      >
        <div
          className={`mshell-track${drag === null ? " mshell-track-settling" : ""}${moving ? " mshell-track-moving" : ""}`}
          style={{
            transform: `translateX(calc(${-page * 100}% + ${Math.round(offset)}px))`,
            transitionDuration: drag === null ? `${settleMs}ms` : undefined,
          }}
        >
          <section className={paneClass(0)} aria-label="Texas Hold'em" inert={page !== 0}>
            <PlayPane
              profile={profile}
              loading={loading}
              sessionReady={sessionReady}
              error={error}
              cashOutNotice={cashOutNotice}
              onDismissCashOut={onDismissCashOut}
              authNotice={authNotice}
              onDismissAuthNotice={onDismissAuthNotice}
              showSavePrompt={showSavePrompt}
              onSaveProgress={onSaveProgress}
              onDismissSaveProgress={onDismissSaveProgress}
              needsTopUp={needsTopUp}
              onClaimBackstop={onClaimBackstop}
              onOpenBuyIn={onOpenBuyIn}
              onHostPrivate={onHostPrivate}
              onJoinCode={onJoinCode}
              onOpenFriends={onOpenFriends}
              onRankUp={() => goTo(0)}
              onSeeArcade={() => goTo(1)}
            />
          </section>

          <section className={paneClass(1)} aria-label="Ante Up" inert={page !== 1}>
            <AnteUpPane profile={profile} />
          </section>

          <section className={paneClass(2)} aria-label="Leaderboard" inert={page !== 2}>
            {(reached[2] ?? true) && <Leaderboard embedded />}
          </section>

          <section className={paneClass(3)} aria-label="Profile" inert={page !== 3}>
            <YouPane
              profile={profile}
              onSignOut={onSignOut}
              soundEnabled={soundEnabled}
              onToggleSound={onToggleSound}
              musicEnabled={musicEnabled}
              onToggleMenuMusic={onToggleMenuMusic}
              betStyle={betStyle}
              onCycleBetStyle={onCycleBetStyle}
              onEditProfile={onEditProfile}
              dailyGold={dailyGold}
              claimingGold={claimingGold}
              onClaimDailyGold={onClaimDailyGold}
              pushPermission={pushPermission}
              pushSubscribed={pushSubscribed}
              onTogglePushNotifications={onTogglePushNotifications}
            />
          </section>
        </div>
      </div>

      <TabBar activeIndex={page} onSelect={goTo} profile={profile} />
    </div>
  );
}

function anteUpGames(limit?: number) {
  const { featuredDuel, cards, total } = playRailGames(ARCADE_GAMES, limit);
  return { cards: featuredDuel ? [featuredDuel, ...cards] : cards, total };
}

const ALL_ARCADE_GAMES = anteUpGames(Number.POSITIVE_INFINITY);

function AnteUpPane({ profile }: { profile: PlayerProfile }) {
  const wallet = toArcadeWallet(profile);
  const games = ALL_ARCADE_GAMES.cards;
  return (
    <section className="mshell-section" aria-labelledby="mshell-anteup-pane-heading">
      <div className="mshell-section-head">
        <h2 id="mshell-anteup-pane-heading" className="lobby-kicker">Ante Up</h2>
        <span className="mshell-section-link">{games.length} games</span>
      </div>
      <div className="mshell-game-grid">
        {games.map((game) => (
          <RailGameCard key={game.id} game={game} wallet={wallet} />
        ))}
      </div>
    </section>
  );
}

const PLAY_RAIL = anteUpGames();

function PlayPane({
  profile,
  loading,
  sessionReady,
  error,
  cashOutNotice,
  onDismissCashOut,
  authNotice,
  onDismissAuthNotice,
  showSavePrompt,
  onSaveProgress,
  onDismissSaveProgress,
  needsTopUp,
  onClaimBackstop,
  onOpenBuyIn,
  onHostPrivate,
  onJoinCode,
  onOpenFriends,
  onRankUp,
  onSeeArcade,
}: {
  profile: PlayerProfile;
  loading: boolean;
  sessionReady: boolean;
  error: string | null;
  cashOutNotice: number | null;
  onDismissCashOut: () => void;
  authNotice: string | null;
  onDismissAuthNotice: () => void;
  showSavePrompt: boolean;
  onSaveProgress: () => void;
  onDismissSaveProgress: () => void;
  needsTopUp: boolean;
  onClaimBackstop: () => void;
  onOpenBuyIn: () => void;
  onHostPrivate: () => void;
  onJoinCode: (code: string) => void;
  onOpenFriends: () => void;
  onRankUp: () => void;
  onSeeArcade: () => void;
}) {
  const wallet = toArcadeWallet(profile);
  const [joinCode, setJoinCode] = useState("");

  const submitJoin = (event: FormEvent) => {
    event.preventDefault();
    if (joinCode.trim().length !== 6) return;
    selectSound();
    onJoinCode(joinCode.trim());
  };

  return (
    <>
      <LobbyNotices
        loading={loading}
        cashOutNotice={cashOutNotice}
        onDismissCashOut={onDismissCashOut}
        authNotice={authNotice}
        onDismissAuthNotice={onDismissAuthNotice}
        showSavePrompt={showSavePrompt}
        onSaveProgress={onSaveProgress}
        onDismissSaveProgress={onDismissSaveProgress}
        needsTopUp={needsTopUp}
        onClaimBackstop={onClaimBackstop}
      />
      <InstallPrompt />

      {error && <p className="form-error"><X size={14} /> {error}</p>}

      <FirstRunStrip profile={profile} onTakeSeat={onOpenBuyIn} />

      <PlayRail
        profile={profile}
        loading={loading}
        sessionReady={sessionReady}
        onOpenBuyIn={onOpenBuyIn}
      />

      <AnteUpRail cards={PLAY_RAIL.cards} total={PLAY_RAIL.total} wallet={wallet} onSeeAll={onSeeArcade} />

      <RankUpCard onRankUp={onRankUp} />

      <div className="mshell-grid">
        <button type="button" className="mshell-card mshell-tile mshell-tile-compact" onClick={() => { tapSound(); onHostPrivate(); }}>
          <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
          <span className="mshell-tile-body">
            <strong>Private table</strong>
            <small>Share a code</small>
          </span>
        </button>
        <button type="button" className="mshell-card mshell-tile mshell-tile-compact" onClick={() => { tapSound(); onOpenFriends(); }}>
          <Users size={20} strokeWidth={1.8} aria-hidden="true" />
          <span className="mshell-tile-body">
            <strong>Friends</strong>
            <small>People you play with</small>
          </span>
        </button>
      </div>

      <form className="mshell-card mshell-code-form" onSubmit={submitJoin}>
        <div className="hub-code-row">
          <input
            id="mshell-join-code"
            aria-label="Join with a room code"
            value={joinCode}
            maxLength={6}
            onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            placeholder="ROOM CODE"
            autoComplete="off"
          />
          <button type="submit" disabled={loading || !sessionReady || joinCode.trim().length !== 6}>
            Join
          </button>
        </div>
      </form>

      <Link className="mshell-card mshell-row" href="/challenges" onClick={tapSound}>
        <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />
        <span className="mshell-row-body">
          <strong>Challenges</strong>
          <small>Daily and weekly objectives</small>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </>
  );
}

function YouPane({
  profile,
  onSignOut,
  onEditProfile,
  dailyGold,
  claimingGold,
  onClaimDailyGold,
  soundEnabled,
  onToggleSound,
  musicEnabled,
  onToggleMenuMusic,
  betStyle,
  onCycleBetStyle,
  pushPermission,
  pushSubscribed,
  onTogglePushNotifications,
}: {
  profile: PlayerProfile;
  onSignOut: () => void;
  onEditProfile: () => void;
  dailyGold: DailyGoldState | null;
  claimingGold: boolean;
  onClaimDailyGold: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  musicEnabled: boolean;
  onToggleMenuMusic: () => void;
  betStyle: BetAnimationStyle;
  onCycleBetStyle: () => void;
  pushPermission: NotificationPermission | "unsupported";
  pushSubscribed: boolean;
  onTogglePushNotifications: () => void;
}) {
  const dailyReady = dailyGold === "ready";
  const dailyClaimed = dailyGold === "claimed";

  return (
    <>
      <div className="mshell-card mshell-me">
        <ProfileAvatar profile={{ ...profile, avatarCosmetic: profile.equipped.avatar2d }} />
        <span className="mshell-me-body">
          <strong>{profile.displayName}</strong>
          <small>
            {profile.unlimitedGold
              ? "Unlimited Gold"
              : `${profile.goldBalance.toLocaleString()} Gold`}
            {profile.isRegistered ? "" : " · Guest"}
          </small>
        </span>
        <button type="button" className="mshell-action" onClick={() => { tapSound(); onEditProfile(); }}>
          Edit
        </button>
      </div>

      {(dailyReady || dailyClaimed) && (
        <div className="mshell-card">
          {(dailyReady || dailyClaimed) && (
            <button
              type="button"
              className="mshell-row"
              disabled={dailyClaimed || claimingGold}
              onClick={() => { selectSound(); onClaimDailyGold(); }}
            >
              <Gift size={19} strokeWidth={1.8} aria-hidden="true" />
              <span className="mshell-row-body">
                <strong>
                  {dailyClaimed
                    ? "Daily Gold claimed"
                    : claimingGold ? "Claiming" : "Claim your daily Gold"}
                </strong>
                <small>{dailyClaimed ? "Come back tomorrow for more" : "One free top-up a day"}</small>
              </span>
              {!dailyClaimed && <ChevronRight size={18} aria-hidden="true" />}
            </button>
          )}
        </div>
      )}

      <div className="mshell-section">
        <span className="lobby-kicker">Settings</span>
        <div className="mshell-card">
          <button type="button" className="mshell-row" onClick={() => { selectSound(); onToggleSound(); }}>
            {soundEnabled ? <Volume2 size={19} strokeWidth={1.8} aria-hidden="true" /> : <VolumeX size={19} strokeWidth={1.8} aria-hidden="true" />}
            <span className="mshell-row-body"><strong>Sound</strong></span>
            <span className="mshell-setting-value">{soundEnabled ? "On" : "Off"}</span>
          </button>
          <div className="mshell-rule" />
          <button type="button" className="mshell-row" onClick={() => { selectSound(); onToggleMenuMusic(); }}>
            <Music2 size={19} strokeWidth={1.8} aria-hidden="true" />
            <span className="mshell-row-body"><strong>Menu music</strong></span>
            <span className="mshell-setting-value">{musicEnabled ? "On" : "Off"}</span>
          </button>
          <div className="mshell-rule" />
          <button type="button" className="mshell-row" onClick={() => { selectSound(); onCycleBetStyle(); }}>
            <Sparkles size={19} strokeWidth={1.8} aria-hidden="true" />
            <span className="mshell-row-body"><strong>Chip style</strong></span>
            <span className="mshell-setting-value">{betStyleLabel(betStyle).replace(/^Chip style: /, "")}</span>
          </button>
          {profile.isRegistered && pushPermission !== "unsupported" && (
            <>
              <div className="mshell-rule" />
              <button
                type="button"
                className="mshell-row"
                disabled={pushPermission === "denied"}
                onClick={() => { selectSound(); onTogglePushNotifications(); }}
              >
                {pushSubscribed
                  ? <Bell size={19} strokeWidth={1.8} aria-hidden="true" />
                  : <BellOff size={19} strokeWidth={1.8} aria-hidden="true" />}
                <span className="mshell-row-body">
                  <strong>
                    {pushPermission === "denied" ? "Notifications blocked" : "Notifications"}
                  </strong>
                  {pushPermission === "denied" && <small>Check your browser/device settings</small>}
                </span>
                {pushPermission !== "denied" && (
                  <span className="mshell-setting-value">{pushSubscribed ? "On" : "Off"}</span>
                )}
              </button>
            </>
          )}
          <div className="mshell-rule" />
          {/* A guest has no account to sign out of, so the same slot offers
              the one thing that keeps their Gold: making one. */}
          <button type="button" className="mshell-row" onClick={() => { tapSound(); onSignOut(); }}>
            {profile.isRegistered
              ? <LogOut size={19} strokeWidth={1.8} aria-hidden="true" />
              : <Cloud size={19} strokeWidth={1.8} aria-hidden="true" />}
            <span className="mshell-row-body">
              <strong>{profile.isRegistered ? "Sign out" : "Save your progress"}</strong>
              {!profile.isRegistered && <small>Keep your Gold if you switch phones</small>}
            </span>
          </button>
        </div>
      </div>

      <div className="mshell-section">
        <span className="lobby-kicker">More</span>
        <div className="mshell-grid">
          <Link className="mshell-card mshell-tile" href="/collection" onClick={tapSound}>
            <Layers size={19} strokeWidth={1.8} aria-hidden="true" />
            <strong>Collection</strong>
            <small>Avatars and card backs</small>
          </Link>
          <Link className="mshell-card mshell-tile" href="/achievements" onClick={tapSound}>
            <Medal size={19} strokeWidth={1.8} aria-hidden="true" />
            <strong>Achievements</strong>
            <small>Badges and milestones</small>
          </Link>
          <Link className="mshell-card mshell-tile" href="/rewards" onClick={tapSound}>
            <Gift size={19} strokeWidth={1.8} aria-hidden="true" />
            <strong>Rewards</strong>
            <small>Every way to earn Gold</small>
          </Link>
          <BrowserOnly fallback={<Link className="mshell-card mshell-tile" href="/help" onClick={tapSound}>
            <HelpCircle size={19} strokeWidth={1.8} aria-hidden="true" />
            <strong>Account help</strong>
            <small>Support and privacy</small>
          </Link>}>
            <Link className="mshell-card mshell-tile" href="/store/gold" onClick={tapSound}>
              <Coins size={19} strokeWidth={1.8} aria-hidden="true" />
              <strong>Buy Gold</strong>
              <small>Never required to play</small>
            </Link>
          </BrowserOnly>
          <Link className="mshell-card mshell-tile" href="/how-to-play" onClick={tapSound}>
            <HelpCircle size={19} strokeWidth={1.8} aria-hidden="true" />
            <strong>How to Play</strong>
            <small>Rules and hand rankings</small>
          </Link>
        </div>
      </div>

      <SiteFooter />
    </>
  );
}
