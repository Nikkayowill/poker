"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { spendableGold, TableShellFrame, TierPicker, useTableRequests, WaitingSeats } from "@/components/pvp/table-kit";
import { useAppShell } from "@/components/shell/app-shell";
import { AccountGate } from "@/components/shared/account-gate";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { CHEAPEST_TIER, isStakesTier, TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import { HEADS_UP_STATE_CHANGED, headsUpChannelName } from "@/lib/heads-up/heads-up-channel";
import { watchInvalidations } from "@/lib/realtime/watch-invalidations";
import type { HeadsUpTableView } from "@/lib/server/heads-up-service";
import { hasStackAcresReturn, keepStackAcresReturn, stackAcresReturnHref } from "@/lib/stackacres-return";
import { browserSupabase } from "@/lib/supabase/browser-client";

interface LobbyResponse {
  table: HeadsUpTableView | null;
  invites: HeadsUpTableView[];
}

export function HeadsUpShell() {
  const router = useRouter();
  const [table, setTable] = useState<HeadsUpTableView | null>(null);
  const [invites, setInvites] = useState<HeadsUpTableView[]>([]);
  const { profile } = useAppShell();
  const [tier, setTier] = useState<StakesTier>(CHEAPEST_TIER);
  const [inviteTarget, setInviteTarget] = useState<{ id: string; name: string } | null>(null);
  const fromStackAcres = useSyncExternalStore(
    () => () => undefined,
    () => hasStackAcresReturn(window.location.search),
    () => false,
  );

  const { loaded, busy, error, setError, refresh, send } = useTableRequests<LobbyResponse, HeadsUpTableView>(
    "/api/heads-up",
    useCallback((data, source, admit) => {
      if (source === "refused") return;
      if (data.table !== undefined && admit(data.table)) setTable(data.table);
      if (data.invites) setInvites(data.invites);
    }, []),
    "Could not reach the match. Check your connection.",
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const id = params.get("invite");
      const name = params.get("name");
      if (id) setInviteTarget({ id, name: name || "your friend" });
      const requestedTier = params.get("tier");
      if (isStakesTier(requestedTier)) setTier(requestedTier);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const profileId = profile?.id;
  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase || !profileId) return;
    return watchInvalidations({
      supabase,
      channelName: headsUpChannelName(profileId),
      event: HEADS_UP_STATE_CHANGED,
      refresh,
    });
  }, [profileId, refresh]);

  useEffect(() => {
    if (table?.gameId) navigateWithOrb(() => router.push(keepStackAcresReturn(`/?table=${table.gameId}`, window.location.search)));
  }, [table?.gameId, router]);

  const balance = spendableGold(profile);

  return (
    <TableShellFrame
      back={<>
        <FloorBackLink />
        {fromStackAcres && <a className="sa-return-lounge" href={stackAcresReturnHref(window.location.search)}>← Return to Lounge</a>}
      </>}
      error={error}
      onDismissError={() => setError(null)}
    >
      {table && table.status === "waiting" ? (
        <HeadsUpWaitingRoom
          table={table}
          busy={busy}
          onLeave={() => { tapSound(); void send(`/api/heads-up/${table.id}`, { action: "leave" }); }}
        />
      ) : (
        <HeadsUpLobby
          loaded={loaded}
          busy={busy}
          balance={balance}
          tier={tier}
          onTier={setTier}
          invites={invites}
          inviteTarget={inviteTarget}
          onQuickPlay={() => { selectSound(); void send("/api/heads-up", { action: "quick-play", tier }); }}
          onInviteFriend={() => {
            if (!inviteTarget) return;
            selectSound();
            void send("/api/heads-up", { action: "invite", tier, friendProfileId: inviteTarget.id });
          }}
          onAcceptInvite={(id) => { selectSound(); void send(`/api/heads-up/${id}`, { action: "join" }); }}
        />
      )}
    </TableShellFrame>
  );
}

function HeadsUpLobby({
  loaded,
  busy,
  balance,
  tier,
  onTier,
  invites,
  inviteTarget,
  onQuickPlay,
  onInviteFriend,
  onAcceptInvite,
}: {
  loaded: boolean;
  busy: boolean;
  balance: number;
  tier: StakesTier;
  onTier: (tier: StakesTier) => void;
  invites: HeadsUpTableView[];
  inviteTarget: { id: string; name: string } | null;
  onQuickPlay: () => void;
  onInviteFriend: () => void;
  onAcceptInvite: (id: string) => void;
}) {
  const config = TIER_CONFIG[tier];
  const canAfford = balance >= config.minBuyIn;

  return (
    <div className="duel-lobby">
      <div className="floor-head">
        <div className="lobby-kicker">Heads-up · winner takes both stacks</div>
        <h1>Heads-Up Poker</h1>
        <p>You against one opponent, hand after hand, until someone busts. No rebuys, no bots.</p>
      </div>

      {invites.length > 0 && (
        <section className="duel-panel">
          <h2 className="floor-section-head">Invited to play</h2>
          <ul className="duel-challenge-list">
            {invites.map((invite) => {
              const host = invite.players.find((p) => p.profileId === invite.hostId);
              return (
                <li key={invite.id} className="duel-challenge">
                  <span className="duel-avatar" style={{ background: host?.accent ?? "var(--gold-light)" }} aria-hidden="true">
                    {host?.initials ?? "??"}
                  </span>
                  <span className="duel-challenge-identity">
                    <strong>{host?.displayName ?? "A friend"}</strong>
                    <small>{invite.stake.toLocaleString()} Gold · {TIER_CONFIG[invite.tier].label}</small>
                  </span>
                  <button
                    type="button"
                    className="floor-play"
                    disabled={busy || balance < invite.stake}
                    onClick={() => onAcceptInvite(invite.id)}
                  >
                    {balance < invite.stake ? "Low Gold" : "Play"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="duel-panel">
        <h2 className="floor-section-head">Choose stakes</h2>
        <TierPicker tier={tier} balance={balance} onTier={onTier} />

        {inviteTarget ? (
          <>
            <p className="duel-pot-note">
              Inviting <strong>{inviteTarget.name}</strong> — you each stake {config.minBuyIn.toLocaleString()} Gold.
            </p>
            <AccountGate>
              <button type="button" className="floor-play duel-open" disabled={busy || !loaded || !canAfford} onClick={onInviteFriend}>
                {!loaded ? "…" : !canAfford ? "Not enough Gold" : `Invite ${inviteTarget.name}`}
              </button>
              {loaded && !canAfford && <GoldShortfallHint needed={config.minBuyIn} />}
            </AccountGate>
          </>
        ) : (
          <>
            <p className="duel-pot-note">
              {canAfford
                ? <>You each stake {config.minBuyIn.toLocaleString()} Gold. Winner takes the full {(config.minBuyIn * 2).toLocaleString()}.</>
                : `You need ${config.minBuyIn.toLocaleString()} Gold to play this tier.`}
            </p>
            <AccountGate>
              <button type="button" className="floor-play duel-open" disabled={busy || !loaded || !canAfford} onClick={onQuickPlay}>
                {!loaded ? "…" : !canAfford ? "Not enough Gold" : "Quick Play"}
              </button>
              {loaded && !canAfford && <GoldShortfallHint needed={config.minBuyIn} />}
            </AccountGate>
          </>
        )}
      </section>

      <p className="duel-footnote">No house cut. Every Gold staked goes to whoever wins the match.</p>
    </div>
  );
}

function HeadsUpWaitingRoom({
  table,
  busy,
  onLeave,
}: {
  table: HeadsUpTableView;
  busy: boolean;
  onLeave: () => void;
}) {
  return (
    <div className="crib-waiting">
      <div className="floor-head">
        <div className="lobby-kicker">{table.stake.toLocaleString()} Gold each · pot {table.pot.toLocaleString()}</div>
        <h1>Waiting for an opponent</h1>
        <p>{table.players.length} of 2 seated — the match deals the instant the seat fills.</p>
      </div>

      <WaitingSeats table={table} maxSeats={2} guestLabel={() => "Opponent"} />

      <div className="duel-controls crib-waiting-controls">
        <button type="button" className="duel-resign" disabled={busy} onClick={onLeave}>
          Leave
        </button>
      </div>
    </div>
  );
}
