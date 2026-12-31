"use client";

import { useSyncExternalStore } from "react";
import { dailyBest, dailyTarget, utcFishingDay } from "@/lib/stackacres/daily-fishing";
import type { FishLog } from "@/lib/stackacres/fish-log";
import { DEPTH_LABEL, FISH, FISH_DEPTH, WATER_LABEL, fishLengthLabel, type Bite } from "@/lib/stackacres/fishing";
import type { FishingBook } from "@/lib/stackacres/fishing-trips";
import { serverNow } from "@/lib/stackacres/server-clock";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";
import styles from "./daily-fishing.module.css";

// The target changes at UTC midnight, independent of the farm's sleep clock.
function subscribeFishingDay(notify: () => void) {
  let timer: number;
  function refresh() {
    window.clearTimeout(timer);
    const now = serverNow();
    const midnight = (utcFishingDay(now) + 1) * 86_400_000;
    timer = window.setTimeout(refresh, midnight - now);
    notify();
  }
  refresh();
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
  window.addEventListener("focus", refresh);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("pageshow", refresh);
    window.removeEventListener("focus", refresh);
  };
}

function useFishingDay() {
  return useSyncExternalStore(subscribeFishingDay, () => utcFishingDay(serverNow()), () => null);
}

export function DailyFishingCard({ book, log }: { book: FishingBook; log: FishLog }) {
  const day = useFishingDay();
  if (day === null) return null;
  const species = dailyTarget(day);
  const { label, water, length } = FISH[species];
  const spot = water === "harbour" ? "a City bank or pier" : "an inland bank or the Homestead dock";
  const best = dailyBest(book.daily, day);
  const lifetime = log[species]?.best;

  return (
    <section className={styles.card} aria-label="Daily fishing target">
      <div className={styles.heading}>
        {lifetime ? <StackAcresIcon name={`ico-fish-${species}`} size={32} /> : <StackAcresMuiIcon name="rod" />}
        <div>
          <span className={styles.caption}>Daily target · Until 00:00 UTC</span>
          <strong className={styles.name}>{label}</strong>
        </div>
      </div>
      <div className={styles.row}>
        <span>{WATER_LABEL[water]}</span>
        <span>Try {DEPTH_LABEL[FISH_DEPTH[species]]}</span>
      </div>
      <div className={styles.row}>
        {best > 0 ? <strong className={styles.caught}>Caught · Today’s best {fishLengthLabel(best)}</strong>
          : <strong>Not caught today</strong>}
        {lifetime && <span>All-time best {fishLengthLabel(lifetime)}</span>}
      </div>
      <span>{best === 0 ? `Cast from ${spot}. Use the rod if the net won’t fit.`
        : best < length[1] ? "Try for a longer one today." : "As long as they grow!"}</span>
    </section>
  );
}

export function DailyFishingResult({ book, fish }: { book: FishingBook; fish: Bite }) {
  const day = useFishingDay();
  if (day === null || dailyTarget(day) !== fish.species || !dailyBest(book.daily, day)) return null;
  return <span className={styles.result}>Daily target met</span>;
}
