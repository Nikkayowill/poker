"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Coins } from "lucide-react";
import type { PlayerProfile } from "@/lib/profile/types";

const COUNT_UP_MS = 450;

interface CountUpState {
  target: number;
  displayed: number;
  /** Set only when a render just decided to animate toward `target`; the
   * tween effect below consumes it once and clears it on the final frame. */
  pendingFrom: number | null;
}

function useCountUp(target: number, skip: boolean): number {
  const [state, setState] = useState<CountUpState>({ target, displayed: target, pendingFrom: null });
  const frameRef = useRef<number | null>(null);

  if (target !== state.target) {
    const from = state.displayed;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shouldAnimate = !skip && !reduceMotion && from !== target;
    setState({
      target,
      displayed: shouldAnimate ? from : target,
      pendingFrom: shouldAnimate ? from : null,
    });
  }

  useEffect(() => {
    if (state.pendingFrom === null) return;
    const from = state.pendingFrom;
    const to = state.target;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / COUNT_UP_MS);
      const eased = 1 - (1 - elapsed) ** 3;
      const done = elapsed >= 1;
      setState((current) => ({
        ...current,
        displayed: done ? to : Math.round(from + (to - from) * eased),
        pendingFrom: done ? null : current.pendingFrom,
      }));
      if (!done) frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [state.pendingFrom, state.target]);

  return state.displayed;
}

export function GoldBadge({
  profile,
  claimable = false,
  justClaimed = false,
}: {
  profile: PlayerProfile;
  /** Daily Gold is waiting. The action itself lives in the player menu. */
  claimable?: boolean;
  justClaimed?: boolean;
}) {
  const displayedBalance = useCountUp(profile.goldBalance ?? 0, profile.unlimitedGold);

  // An unlimited profile is never charged and never credited, so a running
  // total would be a number that doesn't mean anything.
  const balance = profile.unlimitedGold
    ? <strong title="This profile plays for free">Unlimited</strong>
    : <strong>{displayedBalance.toLocaleString()}</strong>;

  return (
    <div className={clsx("gold-badge", justClaimed && "gold-badge-claimed")} data-win-target="gold-badge">
      <span className="gold-balance">
        <Coins size={14} />
        {balance}
      </span>
      {claimable && (
        <span
          className="gold-badge-dot"
          title="Your daily Gold is ready -- claim it from the player menu"
          aria-label="Daily Gold is ready to claim"
          role="status"
        />
      )}
    </div>
  );
}
