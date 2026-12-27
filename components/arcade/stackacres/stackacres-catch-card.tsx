"use client";

import { FISH, FISH_RARITIES, RARITY_LABEL, fishLengthLabel, fishSizeShare, rarityStars, type Bite, type FishRarity } from "@/lib/stackacres/fishing";
import { derbyLine, type Derby } from "@/lib/stackacres/fishing-trips";
import { isTrophy } from "@/lib/stackacres/fish-log";
import type { FishingRun } from "@/lib/stackacres/fishing-score";
import fishArt from "@/lib/stackacres-td/fish-art.json";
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

/** What he has just pulled out, up beside him while he holds it. Taps go through it to the map, which puts the fish away. */
export function StackAcresCatchCard({ fish, run, derby, onRecast }: { derby: Derby | null; fish: LandedFish; run: FishingRun; onRecast: () => void }) {
  const def = FISH[fish.species];
  return (
    <div className="sa-catch-card" data-rarity={def.rarity} role="status">
      {fish.news && <span className="sa-catch-news">{fish.news === "new" ? "New fish!" : "New record!"}</span>}
      <div className="sa-catch-window">
        <img src={`/stackacres-td/fishing/portraits/${fish.species}.png`} alt="" style={{ width: fishArt[fish.species].w * (fishArt[fish.species].w > 110 ? 1.5 : 2) }} />
      </div>
      <strong className="sa-catch-name">{def.label}</strong>
      <RarityStars rarity={def.rarity} />
      <div className="sa-catch-size">
        <span>{isTrophy(fish.species, fish.length) && "Trophy · "}{fishLengthLabel(fish.length)}</span>
        <span className="sa-catch-rule" aria-hidden="true">
          <i style={{ width: `${Math.round(fishSizeShare(fish.species, fish.length) * 100)}%` }} />
        </span>
      </div>
      <span className="sa-catch-worth">Sells for {MACHINE_ITEM_CATALOGUE[fish.species].sellPrice} Gold</span>
      <strong className="sa-catch-score">+{run.gained} · {run.catches} in a row · {run.score} pts</strong>
      {derby && <span>{derbyLine(derby)}</span>}
      <button className="sa-fish-recast" type="button" onClick={onRecast}>Cast again</button>
    </div>
  );
}
