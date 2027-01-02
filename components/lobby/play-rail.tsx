"use client";

import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { BetaSpots } from "@/components/stackacres-beta-spots";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { StackDeadLogo } from "@/components/brand/stackdead-logo";
import { seatArtSrc } from "@/lib/scene/seat-art";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import type { PlayerProfile } from "@/lib/profile/types";

const HOLDEM_FIGURE_ID = "character25";

export function PlayRail({
  profile,
  loading,
  sessionReady,
  onOpenBuyIn,
}: {
  profile: PlayerProfile;
  loading: boolean;
  sessionReady: boolean;
  onOpenBuyIn: () => void;
}) {
  return (
    <section className="mshell-section" aria-label="Play">
      <div className="mshell-section-head">
        <h2 className="lobby-kicker">Play</h2>
      </div>
      <div className="mshell-rail mshell-play-row">
        <div className="mshell-card mshell-play-card mshell-play-holdem">
          <div className="mshell-play-body">
            <span className="lobby-kicker">Poker · No-limit</span>
            <strong className="mshell-play-name">Texas Hold&rsquo;em</strong>
            <span className="mshell-play-meta">Six-max, Heads-Up, Sit &amp; Go</span>
            <button
              type="button"
              className="mshell-primary mshell-play-cta"
              disabled={loading || !sessionReady}
              onClick={() => { selectSound(); onOpenBuyIn(); }}
            >
              {!sessionReady ? "Getting your seat ready" : loading ? "Finding you a table" : "Take a seat"}
              {!loading && sessionReady && <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mshell-play-figure" src={seatArtSrc(HOLDEM_FIGURE_ID, 0)} alt="" draggable={false} />
        </div>

        <Link
          className="mshell-card mshell-play-card mshell-play-mid mshell-play-acres"
          data-locked={!profile.stackacresAccess}
          href="/games/stackacres"
          onClick={tapSound}
          prefetch={false}
        >
          <span className="mshell-premium-badge">
            {profile.stackacresAccess ? "Beta tester" : (
              <>
                <LockKeyhole size={16} strokeWidth={2.75} color="#ff505b" aria-hidden="true" />
                Beta testers only
              </>
            )}
            <BetaSpots compact />
          </span>
          <StackAcresLogo variant="wordmark" className="mshell-play-wordmark" alt="StackAcres" />
          <small>Raise crops and livestock</small>
        </Link>

        <Link
          className="mshell-card mshell-play-card mshell-play-mid mshell-play-dead"
          href="/stackdead"
          onClick={tapSound}
          prefetch={false}
        >
          <StackDeadLogo className="mshell-play-wordmark" />
          <small>Zombie survival · <b>Free</b></small>
        </Link>
      </div>
    </section>
  );
}
