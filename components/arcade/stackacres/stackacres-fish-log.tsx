"use client";

import clsx from "clsx";
import { FISH, FISHING_WATERS, FISH_SPECIES, WATER_LABEL, fishInWater, fishLengthLabel } from "@/lib/stackacres/fishing";
import { kindsCaught, type FishLog } from "@/lib/stackacres/fish-log";
import { RarityStars } from "./stackacres-catch-card";

const WHEN = { any: "Day or night", day: "By day", night: "After dark" } as const;

/** The Fish tab: every kind there is, a shadow until it has been landed, then its best. */
export function StackAcresFishLog({ log }: { log: FishLog }) {
  return (
    <>
      <p className="sa-fish-tally">
        <strong>{kindsCaught(log)}</strong> of {FISH_SPECIES.length} kinds landed
      </p>
      {FISHING_WATERS.map((water) => (
        <section key={water} className="sa-journal-block" aria-labelledby={`sa-fish-${water}`}>
          <h3 id={`sa-fish-${water}`}>{WATER_LABEL[water]}</h3>
          <ul className="sa-fish-grid">
            {fishInWater(water).map((species) => {
              const def = FISH[species];
              const held = log[species];
              return (
                <li key={species} className={clsx("sa-fish-tile", !held && "is-unseen")} data-rarity={def.rarity}>
                  <div className="sa-catch-window">
                    <img src={`/stackacres-td/fishing/portraits/${species}.png`} alt="" loading="lazy" />
                    {held && <span className="sa-fish-count">×{held.caught}</span>}
                  </div>
                  <strong>{held ? def.label : "???"}</strong>
                  <RarityStars rarity={def.rarity} />
                  <span>{held ? `Best ${fishLengthLabel(held.best)}` : WHEN[def.when]}</span>
                  {held && <em>{def.note}</em>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
