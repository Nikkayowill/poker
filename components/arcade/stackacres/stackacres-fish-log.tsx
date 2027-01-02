"use client";

import clsx from "clsx";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { MARKET_BOOTH_LOCATION } from "@/lib/stackacres/town-buyers";
import { DEPTH_LABEL, FISH_DEPTH, FISH, FISHING_WATERS, FISH_SPECIES, WATER_LABEL, fishInWater, fishLengthLabel } from "@/lib/stackacres/fishing";
import { isTrophy, JONAH_PAGES, pageCount, kindsCaught } from "@/lib/stackacres/fish-log";
import { LEGENDS, LEGEND_UNLOCK, memoryOf, waterCount, type Angler } from "@/lib/stackacres/fishing-trips";
import { clockLabel } from "@/lib/stackacres/clock";
import { BELT_TOOL_DEFS } from "@/lib/stackacres/toolbelt";
import { DailyFishingCard } from "./daily-fishing";
import { fishingBankLabel } from "./fishing-bank-label";
import { RarityStars } from "./stackacres-catch-card";

const WHEN = { any: "Day or night", day: "By day", night: "After dark" } as const;

/** The Fish tab: every kind there is, a shadow until it has been landed, then its best. */
export function StackAcresFishLog({ angler: { log, book, update }, inventory }: { angler: Angler; inventory: StackAcresInventory }) {
  return (
    <>
      <p className="sa-fish-tally">
        <strong>{kindsCaught(log)}</strong> of {FISH_SPECIES.length} kinds landed
      </p>
      <p className="sa-fish-tally">
        <strong>{FISH_SPECIES.filter((s) => isTrophy(s, log[s]?.best ?? 0)).length}</strong> trophy sizes · Land a fish in the top fifth of its size range.
      </p>
      <p className="sa-sheet-note">
        Choose a fish in Inventory to see recipes and orders. To sell, take the west road from the farm
        to your booth {MARKET_BOOTH_LOCATION}. Get licensed at the Post Office first.
      </p>
      <DailyFishingCard book={book} log={log} />
      <section className="sa-journal-block" aria-label="Jonah’s notebook">
        <h3>Jonah’s notebook</h3>
        {JONAH_PAGES.map(({ title, fish, note }) => {
          const count = pageCount(log, fish);
          return (
            <details key={title} className="sa-fish-page">
              <summary>{title} · {count === fish.length ? "Complete" : `${count}/${fish.length}`}</summary>
              <p>{note}</p>
              {fish.map((s) => (
                <span key={s}>{log[s] ? "✓" : "○"} {FISH[s].label} · {DEPTH_LABEL[FISH_DEPTH[s]]} · {WHEN[FISH[s].when]}</span>
              ))}
            </details>
          );
        })}
      </section>
      {FISHING_WATERS.map((water) => (
        <section key={water} className="sa-journal-block" aria-labelledby={`sa-fish-${water}`}>
          <h3 id={`sa-fish-${water}`}>{WATER_LABEL[water]}</h3>
          <details className="sa-fish-page">
            <summary>{LEGENDS[water].name} · {waterCount(log, water) < LEGEND_UNLOCK
              ? `${waterCount(log, water)}/${LEGEND_UNLOCK} kinds to track` : `${book.releases[water]?.count ?? 0} releases`}</summary>
            <p>{LEGENDS[water].story} {LEGENDS[water].tell} Open the fishing kit at the water and choose Trips to track this fish.</p>
          </details>
          <ul className="sa-fish-grid">
            {fishInWater(water).map((species) => {
              const def = FISH[species];
              const held = log[species];
              const memory = memoryOf(book, log, species);
              return (
                <li key={species} className={clsx("sa-fish-tile", !held && "is-unseen")} data-rarity={def.rarity}>
                  <div className="sa-catch-window">
                    <img src={`/stackacres-td/fishing/portraits/${species}.png`} alt="" loading="lazy" />
                    {held && <span className="sa-fish-count">{held.caught} caught</span>}
                  </div>
                  <strong>{held ? def.label : "???"}</strong>
                  <RarityStars rarity={def.rarity} />
                  <span>{DEPTH_LABEL[FISH_DEPTH[species]]} · {WHEN[def.when]}</span>
                  {held && <strong>{isTrophy(species, held.best) ? "Trophy" : "Best"} {fishLengthLabel(held.best)}</strong>}
                  {held && <span>{inventoryQuantity(inventory, species)} in Inventory</span>}
                  {held && <em>{def.note}</em>}
                  {memory && <span>{fishingBankLabel(memory.bank, water)} · {clockLabel(memory.hour)} · {DEPTH_LABEL[memory.depth]} · {BELT_TOOL_DEFS[memory.gear].label}</span>}
                  {held && <button type="button" className="sa-fish-pin" aria-pressed={book.pinned === species}
                    onClick={() => update((b) => ({ ...b, pinned: species }))}>
                    {book.pinned === species ? "On display" : "Pin at home"}
                  </button>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
