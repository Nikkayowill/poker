"use client";

import { BrowserOnly } from "@/components/shell/browser-only";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Coins } from "lucide-react";
import type { PlayerProfile } from "@/lib/profile/types";
import { dailyGoldState } from "@/lib/profile/daily-gold";
import { backstopState, BACKSTOP_COOLDOWN_MS, BACKSTOP_GRANT } from "@/lib/profile/backstop";
import { streakMultiplier, STREAK_CAP_DAYS } from "@/lib/progression/streak";
import { CHEAPEST_TIER, TIER_CONFIG } from "@/lib/game/tiers";
import { tapSound } from "@/lib/audio/ui-sounds";

export function RewardsHub() {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/profile", { cache: "no-store" });
        if (!mounted.current) return;
        if (response.ok) setProfile(((await response.json()) as { profile: PlayerProfile }).profile);
      } catch {
      } finally {
        if (mounted.current) setLoaded(true);
      }
    }, 0);
    return () => {
      mounted.current = false;
      window.clearTimeout(timer);
    };
  }, []);

  const now = new Date();
  const daily = dailyGoldState(profile, now);
  const backstop = backstopState(profile, now, TIER_CONFIG[CHEAPEST_TIER].minBuyIn);
  const maxMultiplier = streakMultiplier(STREAK_CAP_DAYS);

  return (
    <main className="floor-shell">
      <header className="floor-bar">
        <Link className="floor-back" href="/" onClick={tapSound}>← The floor</Link>
        <span className="gold-balance floor-wallet">
          <Coins size={13} aria-hidden="true" />
          <strong>
            {!loaded || !profile
              ? "—"
              : profile.unlimitedGold ? "Unlimited" : profile.goldBalance.toLocaleString()}
          </strong>
        </span>
      </header>

      <div className="floor-head">
        <div className="lobby-kicker">Rewards</div>
        <h1>Every way into Gold.</h1>
        <p>Earn Gold by playing and completing challenges.</p>
      </div>

      <section className="floor-section" aria-labelledby="rewards-earn">
        <h2 className="floor-section-head" id="rewards-earn">Earn it</h2>
        <div className="floor-free-grid">
          <article className="floor-card">
            <strong>Daily &amp; weekly missions</strong>
            <small>Objectives credit Gold the moment they&rsquo;re complete — nothing to claim.</small>
            <Link className="floor-play" href="/challenges" onClick={tapSound}>Open Challenges</Link>
          </article>

          <article className="floor-card">
            <strong>Achievements &amp; badges</strong>
            <small>One-time Gold and cosmetics for lifetime milestones — hands, wins, duels, brain games, rank.</small>
            <Link className="floor-play" href="/achievements" onClick={tapSound}>Open Achievements</Link>
          </article>

          <article className="floor-card">
            <strong>Daily Gold</strong>
            <small>
              Comes back bigger the more days in a row you claim it — up to{" "}
              {maxMultiplier}× at a {STREAK_CAP_DAYS}-day streak. Break the streak and it resets.
            </small>
            <small className="floor-card-stake">{rewardStatusLabel(daily)}</small>
            <Link className="floor-play" href="/" onClick={tapSound}>Open the lobby</Link>
          </article>

          <article className="floor-card">
            <strong>Recovery top-up</strong>
            <small>
              Drop below the cheapest table&rsquo;s buy-in and the lobby tops you up{" "}
              with {BACKSTOP_GRANT.toLocaleString()} Gold, up to once every {BACKSTOP_COOLDOWN_MS / 3_600_000} hours.
            </small>
            <small className="floor-card-stake">{backstopStatusLabel(backstop)}</small>
            {backstop === "ready" && <Link className="floor-play" href="/" onClick={tapSound}>Claim in the lobby</Link>}
          </article>
        </div>
      </section>

      <BrowserOnly>
        <section className="floor-section" aria-labelledby="rewards-buy">
          <h2 className="floor-section-head" id="rewards-buy">Buy it</h2>
          <div className="floor-free-grid">
            <article className="floor-card">
              <strong>Buy Gold</strong>
              <small>Optional, and never required to play a single hand.</small>
              <Link className="floor-play" href="/store/gold" onClick={tapSound}>Open the store</Link>
            </article>

            <article className="floor-card">
              <strong>Support StackChips</strong>
              <small>A voluntary gift toward running costs — grants no Gold and no gameplay edge.</small>
              <Link className="floor-play" href="/store" onClick={tapSound}>Open Support</Link>
            </article>
          </div>
        </section>
      </BrowserOnly>
    </main>
  );
}

function rewardStatusLabel(state: ReturnType<typeof dailyGoldState>): string {
  switch (state) {
    case "ready": return "Ready to claim today";
    case "claimed": return "Claimed today";
    case "guest": return "Sign in to claim";
    case "unlimited": return "Not needed — unlimited Gold";
    default: return "—";
  }
}

function backstopStatusLabel(state: ReturnType<typeof backstopState>): string {
  switch (state) {
    case "ready": return "Available now";
    case "cooldown": return "Already claimed recently";
    case "not-needed": return "Not needed — balance is healthy";
    case "unlimited": return "Not needed — unlimited Gold";
    default: return "—";
  }
}
