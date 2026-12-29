"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import clsx from "clsx";
import { FloorBackLink } from "@/components/arcade/floor-back-link";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { OpenTableList, spendableGold, TableShellFrame, TierPicker, useTableRequests } from "@/components/pvp/table-kit";
import { useAppShell } from "@/components/shell/app-shell";
import { AccountGate } from "@/components/shared/account-gate";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import { isStakesTier, STAKES_TIERS, TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import { watchInvalidations } from "@/lib/realtime/watch-invalidations";
import type { SitAndGoOpenTableView, SitAndGoTableView } from "@/lib/server/sit-and-go-service";
import { SNG_STATE_CHANGED, sitAndGoLobbyChannelName, sitAndGoTableChannelName } from "@/lib/sit-and-go/sit-and-go-channel";
import { browserSupabase } from "@/lib/supabase/browser-client";

const MAX_SEATS = 6;

interface LobbyResponse {
  table: SitAndGoTableView | null;
  tables: SitAndGoOpenTableView[];
}

export function SitAndGoShell() {
  const router = useRouter();
  const [table, setTable] = useState<SitAndGoTableView | null>(null);
  const [openTables, setOpenTables] = useState<SitAndGoOpenTableView[]>([]);
  const { profile } = useAppShell();
  const [tier, setTier] = useState<StakesTier>(STAKES_TIERS[0]);
  const redirected = useRef(false);
  useArcadeSound();

  const { loaded, busy, error, setError, refresh, send } = useTableRequests<LobbyResponse>(
    "/api/sit-and-go",
    useCallback((data, source) => {
      if (source === "refused") return;
      if (data.table !== undefined) setTable(data.table);
      if (data.tables) setOpenTables(data.tables);
    }, []),
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const requested = new URLSearchParams(window.location.search).get("tier");
      if (isStakesTier(requested)) setTier(requested);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const tableId = table?.id ?? null;
  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase) return;
    return watchInvalidations({
      supabase,
      channelName: tableId ? sitAndGoTableChannelName(tableId) : sitAndGoLobbyChannelName(),
      event: SNG_STATE_CHANGED,
      refresh,
    });
  }, [tableId, refresh]);

  useEffect(() => {
    if (table?.status !== "active" || !table.gameId || redirected.current) return;
    redirected.current = true;
    navigateWithOrb(() => router.push(`/?table=${table.gameId}`));
  }, [table, router]);

  const balance = spendableGold(profile);

  return (
    <TableShellFrame back={<FloorBackLink />} error={error} onDismissError={() => setError(null)}>
      {table ? (
        table.status === "waiting" ? (
          <SitAndGoWaitingRoom
            table={table}
            busy={busy}
            onLeave={() => void send(`/api/sit-and-go/${table.id}`, { action: "leave" })}
          />
        ) : (
          <div className="duel-lobby">
            <div className="floor-head">
              <h1>Dealing you in…</h1>
              <p>The table filled — taking you to your seat.</p>
            </div>
          </div>
        )
      ) : (
        <SitAndGoLobby
          loaded={loaded}
          busy={busy}
          balance={balance}
          tier={tier}
          onTier={setTier}
          openTables={openTables}
          onOpen={() => void send("/api/sit-and-go", { tier })}
          onJoin={(id) => void send(`/api/sit-and-go/${id}`, { action: "join" })}
        />
      )}
    </TableShellFrame>
  );
}

function SitAndGoLobby({
  loaded,
  busy,
  balance,
  tier,
  onTier,
  openTables,
  onOpen,
  onJoin,
}: {
  loaded: boolean;
  busy: boolean;
  balance: number;
  tier: StakesTier;
  onTier: (tier: StakesTier) => void;
  openTables: SitAndGoOpenTableView[];
  onOpen: () => void;
  onJoin: (id: string) => void;
}) {
  const entryFee = TIER_CONFIG[tier].minBuyIn;
  const canAfford = balance >= entryFee;

  return (
    <div className="duel-lobby">
      <div className="floor-head">
        <div className="lobby-kicker">6-max, winner takes the pot</div>
        <h1>Sit &amp; Go</h1>
        <p>Everyone starts even. Blinds climb every few hands. Last stack standing takes the whole table.</p>
      </div>

      <section className="duel-panel">
        <h2 className="floor-section-head">Open a table</h2>
        <TierPicker tier={tier} balance={balance} onTier={onTier} />
        <p className="duel-pot-note">
          Every seat pays {entryFee.toLocaleString()} Gold. The winner takes all 6:{" "}
          {(entryFee * MAX_SEATS).toLocaleString()} Gold.
        </p>
        <AccountGate>
          <button type="button" className="floor-play duel-open" disabled={busy || !loaded || !canAfford} onClick={onOpen}>
            {!loaded ? "…" : !canAfford ? "Not enough Gold" : `Open a ${entryFee.toLocaleString()} Gold table`}
          </button>
          {loaded && !canAfford && <GoldShortfallHint needed={entryFee} />}
        </AccountGate>
      </section>

      <OpenTableList
        tables={openTables.map((t) => ({ ...t, price: t.entryFee, tierLabel: TIER_CONFIG[t.tier].label }))}
        loaded={loaded}
        busy={busy}
        balance={balance}
        onJoin={onJoin}
      />

      <p className="duel-footnote">No house cut. Every Gold staked at this table goes to whoever wins it.</p>
    </div>
  );
}

function SitAndGoWaitingRoom({
  table,
  busy,
  onLeave,
}: {
  table: SitAndGoTableView;
  busy: boolean;
  onLeave: () => void;
}) {
  return (
    <div className="crib-waiting">
      <div className="floor-head">
        <div className="lobby-kicker">
          {TIER_CONFIG[table.tier].label} · {table.entryFee.toLocaleString()} Gold each · pot{" "}
          {(table.entryFee * table.maxSeats).toLocaleString()}
        </div>
        <h1>Waiting for players</h1>
        <p>{table.seatedCount} of {table.maxSeats} seated — the table deals the instant it fills.</p>
      </div>

      <ol className="crib-seats" aria-label="Registered players">
        {Array.from({ length: table.maxSeats }, (_, seat) => {
          const filled = seat < table.seatedCount;
          const isYou = seat === table.yourSeat;
          return (
            <li key={seat} className={clsx("crib-seat", !filled && "crib-seat-open")}>
              {filled ? (
                <span className="crib-seat-empty">{isYou ? "You" : `Seat ${seat + 1}`}</span>
              ) : (
                <span className="crib-seat-empty">Open seat</span>
              )}
            </li>
          );
        })}
      </ol>

      <div className="duel-controls crib-waiting-controls">
        <button type="button" className="duel-resign" disabled={busy} onClick={onLeave}>
          Leave table
        </button>
      </div>
    </div>
  );
}
