"use client";

import { Flame } from "lucide-react";
import type { ProgressionPayload } from "@/lib/progression/types";
import { FadeSwap } from "@/components/loading/fade-swap";
import { Skeleton } from "@/components/loading/skeleton";
import { RankJewel } from "./rank-jewel";
import { SoloEarningsPanel } from "./solo-earnings-panel";
import { useProgression } from "./use-progression";

function RankStripSkeleton() {
  return (
    <div className="rank-stack" aria-hidden="true">
      <div className="rank-strip">
        <Skeleton className="skeleton-rank-badge" />
        <div className="rank-body">
          <Skeleton className="skeleton-rank-line" />
          <Skeleton className="skeleton-rank-next" />
        </div>
      </div>
      <div className="earnings-strip">
        <Skeleton className="skeleton-earnings" />
      </div>
    </div>
  );
}

export function RankStrip() {
  const data = useProgression();

  return (
    <FadeSwap ready={data !== null} skeleton={<RankStripSkeleton />}>
      {data && <RankStripContent data={data} />}
    </FadeSwap>
  );
}

function RankStripContent({ data }: { data: ProgressionPayload }) {
  const { progression, daily } = data;
  const { tier, nextTier, toNext } = progression;

  return (
    <div className="rank-stack">
      <section className="rank-strip" aria-label={`Your rank: ${tier.name}`}>
        <RankJewel tier={tier.id} size={56} />

        <div className="rank-body">
          <strong className="rank-name">{tier.name}</strong>
          <span className="rank-points">{progression.points.toLocaleString()} RP</span>
        </div>

        {nextTier && toNext !== null ? (
          <div className="rank-next-chip" title={`${toNext.toLocaleString()} rank points to ${nextTier.name}`}>
            <RankJewel tier={nextTier.id} size={22} shine={false} />
            <span>
              <strong>{toNext.toLocaleString()}</strong> to {nextTier.name}
            </span>
          </div>
        ) : (
          <div className="rank-next-chip rank-next-top">Top of the ladder</div>
        )}

        {daily.streak > 0 && (
          <div className="rank-streak" title={`Daily grant x${daily.multiplier}`}>
            <Flame size={14} aria-hidden="true" />
            <strong>{daily.streak}</strong>
            <small>day{daily.streak === 1 ? "" : "s"}</small>
          </div>
        )}
      </section>
      <SoloEarningsPanel summary={progression.soloEarnings} rank={progression} />
    </div>
  );
}
