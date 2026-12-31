"use client";

import type { ReactNode } from "react";
import { FISH, FISH_RARITIES, RARITY_LABEL, fishLengthLabel, fishSizeShare, rarityStars, type Bite, type FishRarity, type FishingWater } from "@/lib/stackacres/fishing";
import type { FishingMiss } from "@/lib/stackacres/fishing-feedback";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";
import { LEGENDS, derbyLine, type Derby, type FishingBook } from "@/lib/stackacres/fishing-trips";
import { isTrophy } from "@/lib/stackacres/fish-log";
import type { FishingRun } from "@/lib/stackacres/fishing-score";
import { RotateCw, Trophy } from "lucide-react";
import { GENERAL_STORE_LOCATION } from "@/lib/stackacres/town-buyers";
import { MACHINE_ITEM_CATALOGUE } from "@/lib/stackacres/machine-items";

/** A landed fish as the server settled it, and whether it goes down as a first or a best. */
export interface LandedFish extends Bite {
  readonly news: "new" | "record" | null;
}

export function RarityStars({ rarity }: { rarity: FishRarity }) {
  const lit = rarityStars(rarity);
  return (
    <span className="sa-fish-stars" role="img" aria-label={RARITY_LABEL[rarity]}>
      {FISH_RARITIES.map((each, i) => (
        <i key={each} className={i < lit ? "is-lit" : undefined} />
      ))}
    </span>
  );
}

interface CastActions {
  onRecast: () => void;
  onDone: () => void;
}

function CastButtons({ onRecast, onDone, retry, label = retry ? "Try again" : "Cast again" }: CastActions & { retry?: boolean; label?: string }) {
  return (
    <footer>
      <button type="button" onClick={onDone}>Done</button>
      <button className={retry ? "sa-fish-recast sa-fish-retry" : "sa-fish-recast"} type="button" onClick={onRecast}>
        <RotateCw size={16} aria-hidden /> {label}
      </button>
    </footer>
  );
}

export function FishingMissCard({ miss, derby = null, ...actions }: CastActions & { miss: FishingMiss; derby?: Derby | null }) {
  return (
    <section className="sa-catch-card sa-catch-miss" aria-label="Fishing result">
      <div role="status">
        <header>
          <StackAcresMuiIcon name={miss.gear} />
          <strong>{miss.title}</strong>
          {miss.pulls && <small>{miss.pulls}</small>}
        </header>
        {miss.hint && <p>{miss.hint}</p>}
        {derby && <strong className="sa-derby-result">{derbyLine(derby)}</strong>}
      </div>
      <CastButtons retry {...actions} />
    </section>
  );
}

/** The rarest fight there is ends with the fish swimming off, so the card is what he has to show for it. */
export function LegendReleaseCard({ water, accuracy, book, ...actions }: CastActions & {
  water: FishingWater;
  accuracy: number;
  book: FishingBook;
}) {
  const legend = LEGENDS[water];
  const { count = 1, rod = null, net = null } = book.releases[water] ?? {};
  const best = [rod !== null && `Best by rod ${rod}%`, net !== null && `Best by net ${net}%`].filter(Boolean).join(" · ");
  return (
    <section className="sa-catch-card" data-rarity="legendary" aria-label="Tagged and released">
      <header>
        <strong>{count === 1 ? "First tag!" : "Tagged & released!"}</strong>
        <RarityStars rarity="legendary" />
      </header>
      <div className="sa-catch-window">
        <div style={{ backgroundImage: `url(/stackacres-td/fishing/portraits/${legend.species}.png)` }} />
      </div>
      <div className="sa-catch-details" role="status">
        <strong className="sa-catch-name">{legend.name}</strong>
        <span>{FISH[legend.species].label}</span>
        <span>On the fish {Math.round(accuracy * 100)}%</span>
      </div>
      <div className="sa-catch-score">
        <b>{count} {count === 1 ? "release" : "releases"}</b>
        <span>{best}</span>
      </div>
      <CastButtons label="Track again" {...actions} />
    </section>
  );
}

export function StackAcresCatchCard({ fish, tip, order = null, run, derby, dailyResult, ...actions }: CastActions & {
  fish: LandedFish;
  tip: string | null;
  /** What this fish does for the open town order. */
  order?: string | null;
  run: FishingRun;
  derby: Derby | null;
  dailyResult?: ReactNode;
}) {
  const def = FISH[fish.species];
  const trophy = isTrophy(fish.species, fish.length);
  return (
    <section className="sa-catch-card" data-rarity={def.rarity} aria-label="Catch">
      <header>
        <strong>{fish.news === "new" ? "First catch!" : fish.news === "record" ? "Personal best!" : "Landed"}</strong>
        <RarityStars rarity={def.rarity} />
      </header>
      <div className="sa-catch-window">
        <div style={{ backgroundImage: `url(/stackacres-td/fishing/portraits/${fish.species}.png)` }} />
      </div>
      <div className="sa-catch-details" role="status">
        <strong className="sa-catch-name">{def.label}</strong>
        <div className="sa-catch-size">
          <span>{trophy && <Trophy aria-label="Trophy" size={16} />} {fishLengthLabel(fish.length)}</span>
          <span className="sa-catch-rule" aria-hidden>
            <i style={{ width: `${Math.round(fishSizeShare(fish.species, fish.length) * 100)}%` }} />
          </span>
        </div>
        <span>Worth {MACHINE_ITEM_CATALOGUE[fish.species].sellPrice} Gold</span>
        {dailyResult}
      </div>
      <div className="sa-catch-score">
        <b>+{run.gained} pts</b>
        <span>{run.accuracy !== undefined && `On the fish ${Math.round(run.accuracy * 100)}% · `}{run.catches} in a row · {run.score} total</span>
      </div>
      {derby && <strong className="sa-derby-result">{derbyLine(derby)}</strong>}
      {order && <p className="sa-catch-tip" role="status">{order}</p>}
      {fish.news === "new" && !order && <p className="sa-catch-tip" role="status">
        Farm menu → Items. Sell at the General Store {GENERAL_STORE_LOCATION}.
      </p>}
      {tip && <p className="sa-catch-tip">{tip}</p>}
      <CastButtons {...actions} />
    </section>
  );
}
