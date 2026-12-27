"use client";

import { BrowserOnly } from "@/components/shell/browser-only";

import { FormEvent, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Users, X } from "lucide-react";
import { CHEAPEST_TIER, TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import type { BetAnimationStyle } from "@/lib/scene/bet-style";
import type { PlayerProfile } from "@/lib/profile/types";
import type { DailyGoldState } from "@/lib/profile/daily-gold";
import { backstopState } from "@/lib/profile/backstop";
import { accountsEnabled } from "@/lib/auth/client";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { usePhoneViewport } from "@/components/use-media-query";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { StackDeadLogo } from "@/components/brand/stackdead-logo";
import { STACKACRES_TILE_ADVERTISED } from "@/lib/stackacres/tile-advertised";
import { AccountEntryCard } from "@/components/auth/account-entry-card";
import { useEntryOrb } from "@/components/loading/use-entry-orb";
import { startOrb } from "@/lib/loading/orb-transition";
import { EntryHero } from "@/components/auth/entry-hero";
import { SiteFooter } from "@/components/nav/site-footer";
import { FriendsDrawer } from "@/components/social/friends-drawer";
import { InviteBanner } from "@/components/social/invite-banner";
import type { JoinedTable } from "@/components/social/use-table-invites";
import { MissionsPanel } from "@/components/missions/missions-panel";
import { RankStrip } from "@/components/profile/rank-strip";
import { InstallPrompt } from "@/components/install-prompt";
import { LobbyNotices } from "./lobby-notices";
import { FirstRunStrip } from "./first-run-strip";
import { useOnboardingTour } from "@/lib/onboarding/use-onboarding-tour";
import { LOBBY_TOUR_STEPS } from "@/lib/onboarding/tour-steps";
import { ArcadePanel } from "./arcade-panel";
import { BuyInModal } from "./buy-in-modal";
import { MobileShell } from "./mobile-shell";

function tileIndexStyle(index: number): CSSProperties {
  return { "--tile-index": index } as CSSProperties;
}

export function Lobby({
  profile,
  onQuickPlay,
  onHostPrivate,
  onJoinCode,
  onJoinedTable,
  loading,
  sessionReady,
  error,
  cashOutNotice,
  onDismissCashOut,
  onClaimBackstop,
  authNotice,
  onDismissAuthNotice,
  onSaveProgress,
  onEmailSignIn,
  onEmailSignUp,
  onForgotPassword,
  onDismissSaveProgress,
  savePromptDismissed,
  entryComplete,
  authReady,
  signInPending,
  rememberSession,
  onRememberSessionChange,
  onContinueAccount,
  onContinueAsGuest,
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
  profile: PlayerProfile | null;
  onQuickPlay: (name: string, tier: StakesTier, buyIn: number) => void;
  onHostPrivate: (name: string, tier: StakesTier, buyIn: number) => void;
  onJoinCode: (name: string, code: string) => void;
  onJoinedTable: (table: JoinedTable) => void;
  loading: boolean;
  sessionReady: boolean;
  error: string | null;
  cashOutNotice: number | null;
  onDismissCashOut: () => void;
  onClaimBackstop: () => void;
  authNotice: string | null;
  onDismissAuthNotice: () => void;
  onSaveProgress: () => void;
  onEmailSignIn: (email: string, password: string, captchaToken?: string) => void;
  onEmailSignUp: (email: string, password: string, captchaToken?: string) => void;
  onForgotPassword: (email: string, captchaToken?: string) => void;
  onDismissSaveProgress: () => void;
  savePromptDismissed: boolean;
  entryComplete: boolean;
  authReady: boolean;
  signInPending: boolean;
  rememberSession: boolean;
  onRememberSessionChange: (remember: boolean) => void;
  onContinueAccount: () => void;
  onContinueAsGuest: () => void;
  onSignOut: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  musicEnabled: boolean;
  onToggleMenuMusic: () => void;
  betStyle: BetAnimationStyle;
  onCycleBetStyle: () => void;
  /* The phone header carries only the mark and the Gold balance, so the player
   * menu's own rows have to live somewhere. They live in the third pane. */
  dailyGold: DailyGoldState | null;
  claimingGold: boolean;
  onClaimDailyGold: () => void;
  onEditProfile: () => void;
  pushPermission: NotificationPermission | "unsupported";
  pushSubscribed: boolean;
  onTogglePushNotifications: () => void;
}) {
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const name = nameOverride ?? profile?.displayName ?? "";
  const [joinCode, setJoinCode] = useState("");
  const [buyInMode, setBuyInMode] = useState<"join" | "host" | null>(null);
  const [friendsOpen, setFriendsOpen] = useState(false);
  /* A hook, so it must stay above the early returns below. */
  const phone = usePhoneViewport();
  const submitJoin = (event: FormEvent) => {
    event.preventDefault();
    if (joinCode.trim().length !== 6) return;
    selectSound();
    onJoinCode(name.trim() || "You", joinCode.trim());
  };
  const needsTopUp = backstopState(profile, new Date(), TIER_CONFIG[CHEAPEST_TIER].minBuyIn) === "ready";
  const showSavePrompt = Boolean(
    !savePromptDismissed && accountsEnabled() && profile && !profile.isRegistered
    && profile.lastDailyClaimAt === null
    && (profile.goldBalance !== 2000 || profile.updatedAt !== profile.createdAt),
  );
  useOnboardingTour(profile, LOBBY_TOUR_STEPS, entryComplete && sessionReady);
  useEntryOrb(entryComplete, signInPending);

  if (!entryComplete) {
    return (
      <main className="account-entry-page">
        <EntryHero />
        <AccountEntryCard
          ready={authReady && sessionReady}
          accountsAvailable={accountsEnabled()}
          pending={signInPending}
          profile={profile}
          remember={rememberSession}
          error={error}
          onRememberChange={onRememberSessionChange}
          onSignIn={() => { startOrb(); onSaveProgress(); }}
          onEmailSignIn={(email, password, token) => { startOrb(); onEmailSignIn(email, password, token); }}
          onEmailSignUp={(email, password, token) => { startOrb(); onEmailSignUp(email, password, token); }}
          onForgotPassword={onForgotPassword}
          onContinueAccount={() => { startOrb(); onContinueAccount(); }}
          onContinueAsGuest={() => { startOrb(); onContinueAsGuest(); }}
          onSignOut={onSignOut}
        />
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="lobby lobby-hub">
        <section className="hub">
          <div className="hub-head">
            <div className="lobby-kicker">Your seat</div>
            <h1>Preparing your seat…</h1>
            {error && <p className="form-error"><X size={14} /> {error}</p>}
          </div>
        </section>
      </main>
    );
  }

  if (phone) {
    return (
      <main className="lobby lobby-hub lobby-shell">
        <section className="hub">
          <MobileShell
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
            onOpenBuyIn={() => setBuyInMode("join")}
            onHostPrivate={() => setBuyInMode("host")}
            onJoinCode={(code) => onJoinCode(name.trim() || "You", code)}
            onOpenFriends={() => setFriendsOpen(true)}
            onSignOut={profile.isRegistered ? onSignOut : onSaveProgress}
            soundEnabled={soundEnabled}
            onToggleSound={onToggleSound}
            musicEnabled={musicEnabled}
            onToggleMenuMusic={onToggleMenuMusic}
            betStyle={betStyle}
            onCycleBetStyle={onCycleBetStyle}
            pushPermission={pushPermission}
            pushSubscribed={pushSubscribed}
            onTogglePushNotifications={onTogglePushNotifications}
            dailyGold={dailyGold}
            claimingGold={claimingGold}
            onClaimDailyGold={onClaimDailyGold}
            onEditProfile={onEditProfile}
          />
        </section>

        {friendsOpen && <FriendsDrawer onClose={() => setFriendsOpen(false)} onJoinedTable={onJoinedTable} />}
        {profile.isRegistered && <InviteBanner onJoined={onJoinedTable} hidden={friendsOpen || buyInMode !== null} />}
        {buyInMode && (
          <BuyInModal
            title={buyInMode === "host" ? "Host a private table" : "Join a table"}
            description={
              buyInMode === "host"
                ? "Pick your stakes and buy-in, then share the room code with friends."
                : "Pick a stakes tier and how much of your Gold to buy in for."
            }
            goldBalance={profile.goldBalance}
            unlimitedGold={profile.unlimitedGold}
            confirmLabel={buyInMode === "host" ? "Host table" : "Join table"}
            pending={loading}
            onClose={() => setBuyInMode(null)}
            playerName={name}
            onPlayerNameChange={setNameOverride}
            allowFormats={buyInMode === "join"}
            onConfirm={(tier, buyIn) => {
              if (buyInMode === "host") onHostPrivate(name.trim() || "You", tier, buyIn);
              else onQuickPlay(name.trim() || "You", tier, buyIn);
            }}
          />
        )}
      </main>
    );
  }

  return (
    <main className="lobby lobby-hub">
      <section className="hub">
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
        <div className="hub-head">
          <div className="lobby-kicker">{profile.displayName}</div>
          <h1>Pick your game</h1>
          {error && <p className="form-error"><X size={14} /> {error}</p>}
        </div>

        <FirstRunStrip profile={profile} onTakeSeat={() => setBuyInMode("join")} />
        <RankStrip />
        <MissionsPanel />

        <div className="hub-grid" data-tour="game-tiles">
          <button
            type="button"
            className="hub-tile hub-tile-wide hub-tile-play"
            style={tileIndexStyle(0)}
            data-tour="seat-row"
            disabled={loading || !sessionReady}
            onClick={() => { tapSound(); setBuyInMode("join"); }}
          >
            <span className="hub-tile-body">
              <span className="hub-tile-kicker">Poker · No-limit Hold&rsquo;em</span>
              <strong>Texas Hold&rsquo;em</strong>
              <small>
                {!sessionReady
                  ? "Preparing your seat…"
                  : loading
                    ? "Joining table…"
                    : "Six-max cash tables · Take the next open seat"}
              </small>
            </span>
          </button>

          {profile.stackacresAccess ? (
            <Link
              className="hub-tile hub-tile-stackacres"
              href="/games/stackacres"
              style={tileIndexStyle(1)}
              onClick={tapSound}
              prefetch={false}
            >
              <span className="hub-tile-body">
                <StackAcresLogo variant="title" className="hub-tile-stackacres-logo" />
                <small>Raise crops and livestock, sell what they make</small>
              </span>
            </Link>
          ) : (
            STACKACRES_TILE_ADVERTISED && (
              <Link
                className="hub-tile hub-tile-stackacres"
                href="/games/stackacres"
                style={tileIndexStyle(1)}
                onClick={tapSound}
                prefetch={false}
              >
                <span className="hub-tile-body">
                  <StackAcresLogo variant="title" className="hub-tile-stackacres-logo" />
                  <small className="hub-tile-soon">Paid game</small>
                </span>
              </Link>
            )
          )}

          <Link
            className="hub-tile hub-tile-strike"
            href="/stackstrike"
            style={tileIndexStyle(2)}
            onClick={tapSound}
            prefetch={false}
          >
            <span className="hub-tile-body">
              <StackDeadLogo className="hub-tile-strike-logo" />
              <small>Zombie survival</small>
            </span>
          </Link>

          <button
            type="button"
            className="hub-tile hub-tile-private"
            style={tileIndexStyle(3)}
            disabled={loading || !sessionReady}
            onClick={() => { tapSound(); setBuyInMode("host"); }}
          >
            <span className="hub-tile-body">
              <strong>Private table</strong>
              <small>Open a room, share the code</small>
            </span>
          </button>

          <BrowserOnly fallback={<Link className="hub-tile hub-tile-gold" href="/help" style={tileIndexStyle(4)} onClick={tapSound}>
            <span className="hub-tile-body">
              <strong>Account help</strong>
              <small>Support and privacy</small>
            </span>
          </Link>}>
            <Link className="hub-tile hub-tile-gold" href="/store/gold" style={tileIndexStyle(4)} onClick={tapSound}>
              <span className="hub-tile-body">
                <strong>Buy Gold</strong>
                <small>Optional — never required to play</small>
              </span>
            </Link>
          </BrowserOnly>

          <ArcadePanel profile={profile} style={tileIndexStyle(5)} />

          <Link className="hub-tile hub-tile-collection" href="/collection" style={tileIndexStyle(6)} onClick={tapSound}>
            <span className="hub-tile-body">
              <strong>Collection</strong>
              <small>Avatars and card backs</small>
            </span>
          </Link>

          <Link className="hub-tile hub-tile-leaderboard" href="/leaderboard" style={tileIndexStyle(7)} onClick={tapSound}>
            <span className="hub-tile-body">
              <strong>Leaderboard</strong>
              <small>This season&rsquo;s standings</small>
            </span>
          </Link>

          <button
            type="button"
            className="hub-tile hub-tile-friends"
            style={tileIndexStyle(8)}
            onClick={() => { tapSound(); setFriendsOpen(true); }}
          >
            <span className="hub-tile-body">
              <strong>Friends</strong>
              <small>People you play with</small>
            </span>
            <Users className="hub-tile-go" size={18} aria-hidden="true" />
          </button>

          <form className="hub-tile hub-tile-code" style={tileIndexStyle(9)} onSubmit={submitJoin}>
            <label htmlFor="join-code">Join with a room code</label>
            <div className="hub-code-row">
              <input
                id="join-code"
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
        </div>
      </section>

      <SiteFooter />

      {friendsOpen && <FriendsDrawer onClose={() => setFriendsOpen(false)} onJoinedTable={onJoinedTable} />}
      {profile.isRegistered && <InviteBanner onJoined={onJoinedTable} hidden={friendsOpen || buyInMode !== null} />}
      {buyInMode && (
        <BuyInModal
          title={buyInMode === "host" ? "Host a private table" : "Join a table"}
          description={
            buyInMode === "host"
              ? "Pick your stakes and buy-in, then share the room code with friends."
              : "Pick a stakes tier and how much of your Gold to buy in for."
          }
          goldBalance={profile?.goldBalance ?? 0}
          unlimitedGold={profile?.unlimitedGold ?? false}
          confirmLabel={buyInMode === "host" ? "Host table" : "Join table"}
          pending={loading}
          onClose={() => setBuyInMode(null)}
          playerName={name}
          onPlayerNameChange={setNameOverride}
          allowFormats={buyInMode === "join"}
          onConfirm={(tier, buyIn) => {
            if (buyInMode === "host") onHostPrivate(name.trim() || "You", tier, buyIn);
            else onQuickPlay(name.trim() || "You", tier, buyIn);
          }}
        />
      )}
    </main>
  );
}
