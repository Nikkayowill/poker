import { FISH, FISHING_WATERS, FISH_SPECIES, DEPTH_LABEL, fishLengthLabel } from "@/lib/stackacres/fishing";
import { HEIRLOOM_UNLOCK, LEGENDS, LEGEND_UNLOCK, POT_SITES, memoryOf, tagLine, waterCount, type Angler } from "@/lib/stackacres/fishing-trips";
import { kindsCaught } from "@/lib/stackacres/fish-log";
import { clockLabel } from "@/lib/stackacres/clock";
import { calendar } from "@/lib/stackacres/regional";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemNoun } from "@/lib/stackacres/machine-items";
import { RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import { fishingBankLabel } from "./fishing-bank-label";

export function TrophyRoom({ angler: { log, book, update }, inventory, onCook }: {
  angler: Angler;
  inventory: StackAcresInventory;
  onCook: () => void;
}) {
  const caught = FISH_SPECIES.filter((s) => log[s]);
  const pinned = book.pinned && log[book.pinned] ? book.pinned : caught[0];
  const entry = pinned && log[pinned];
  const memory = pinned && memoryOf(book, log, pinned);
  const date = memory && calendar(memory.day);
  return (
    <div className="sa-trophy-room">
      <div className="sa-trophy-plaque">
        {entry ? <>
          <div className="sa-trophy-portrait" style={{ backgroundImage: `url(/stackacres-td/fishing/portraits/${pinned}.png)` }} />
          <strong>{FISH[pinned].label} · {fishLengthLabel(entry.best)}</strong>
          <span>{entry.caught} landed · Personal best</span>
          {memory && date && <>
            <span>{fishingBankLabel(memory.bank, FISH[pinned].water)} · {date.name} {date.date} · {clockLabel(memory.hour)} · {memory.rain ? "Rain" : "Clear"}</span>
            <span>{memory.gear === "net" ? "Cast net" : "Rod"} · {DEPTH_LABEL[memory.depth]} · {memory.bait ? "Radish" : "No bait"}{memory.precision && " · On the shoal"}</span>
          </>}
          <label>Display
            <select value={pinned} onChange={(event) => {
              const species = caught.find((s) => s === event.target.value);
              if (species) update((b) => ({ ...b, pinned: species }));
            }}>
              {caught.map((s) => <option key={s} value={s}>{FISH[s].label}</option>)}
            </select>
          </label>
        </> : <strong>Land your first fish to hang a portrait here.</strong>}
      </div>
      <section>
        <h3>From the lake to the table</h3>
        <p>Make fish chowder at the stew pot. Jonah and Ray both love it as a gift.</p>
        <div className="sa-trip-actions">
          {RECIPE_CATALOGUE.fish_chowder.inputs.map(({ item, quantity }) => (
            <span key={item}>{machineItemNoun(item, quantity)} <b>{inventory[item] ?? 0}/{quantity}</b></span>
          ))}
        </div>
        <button type="button" onClick={onCook}>Go to kitchen · {book.chowders} cooked</button>
      </section>
      <section>
        <h3>At the water’s edge</h3>
        <p>Jonah’s cane rod · {kindsCaught(log) >= HEIRLOOM_UNLOCK ? "Inherited" : `${caught.length}/${HEIRLOOM_UNLOCK} kinds`}</p>
        {FISHING_WATERS.map((w) => <p key={w}>{LEGENDS[w].name} · {waterCount(log, w) < LEGEND_UNLOCK
          ? `${waterCount(log, w)}/${LEGEND_UNLOCK} kinds to unlock` : `${book.releases[w]?.count ?? 0} releases`}
          {book.releases[w] && <><br/><small>{tagLine(book, w)}</small></>}
        </p>)}
        <p>Best derby · {book.derbyBest} pts</p>
        <p>Harbour tags · {book.pots.flats.tagged} {POT_SITES.flats.catch} · {book.pots.reef.tagged} {POT_SITES.reef.catch}</p>
        <small>Your best fish, tags and derby best are kept with your farm, so they follow you to another phone or computer.</small>
      </section>
    </div>
  );
}
