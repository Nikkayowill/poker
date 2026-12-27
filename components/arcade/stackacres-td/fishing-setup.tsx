import { useEffect, useRef, useState } from "react";
import { kindsCaught } from "@/lib/stackacres/fish-log";
import { BANKS, HEIRLOOM_UNLOCK, LEGENDS, LEGEND_UNLOCK, SIGNS, derbyLine, derbyOf, speciesHint, tagLine, waterCount, type Angler } from "@/lib/stackacres/fishing-trips";
import { HarbourSkiff } from "./harbour-skiff";
import { DEPTH_LABEL, FISHING_DEPTHS, isFishingNight, type FishingDepth } from "@/lib/stackacres/fishing";
import type { FishingRun } from "@/lib/stackacres/fishing-score";
import { WATER_TOOLS, BELT_TOOL_DEFS, type FishingGear } from "@/lib/stackacres/toolbelt";
import { StackAcresIcon } from "../stackacres/stackacres-icon";
import { StackAcresMuiIcon } from "../stackacres/stackacres-mui-icon";
import type { CastOut } from "../stackacres/world-contract";

export function FishingSetup({ cast, angler, onTrack, onBack, gear, depth, run, baitHeld, baitOn, onToggleBait, onGear, onDepth }: {
  cast: CastOut;
  angler: Angler;
  onTrack: (track: boolean) => void;
  onBack: () => void;
  gear: FishingGear;
  depth: FishingDepth;
  run: FishingRun;
  baitHeld: number;
  baitOn: boolean;
  onToggleBait: () => void;
  onGear: (gear: FishingGear) => void;
  onDepth: (depth: FishingDepth) => void;
}) {
  const night = isFishingNight(cast.hour);
  const { log, book, update } = angler;
  const dialog = useRef<HTMLDialogElement>(null);
  const [skiff, setSkiff] = useState(false);
  const heirloom = kindsCaught(log) >= HEIRLOOM_UNLOCK;
  const legend = LEGENDS[cast.water];
  const count = waterCount(log, cast.water);
  const derby = book.derby;
  const active = derby && derby.rounds.length < 3;
  const rule = derbyOf(active ? derby.day : cast.day);
  const matched = depth === cast.spot.depth;
  const tag = cast.legend;
  useEffect(() => {
    const panel = dialog.current;
    return () => panel?.close();
  }, []);
  function track(on: boolean) {
    if (on) onDepth(legend.depth);
    onTrack(on);
    dialog.current?.close();
  }
  return (
    <>
      <div className="sa-cast-gear">
        <div role="group" aria-label="Fishing gear">
          {WATER_TOOLS.map((tool) => (
            <button
              key={tool}
              type="button"
              className={`sa-belt-slot${gear === tool ? " is-held" : ""}`}
              aria-pressed={gear === tool}
              onClick={() => onGear(tool)}
            >
              <StackAcresMuiIcon name={tool} />
              {BELT_TOOL_DEFS[tool].label}
            </button>
          ))}
          {!tag && baitHeld > 0 && (
            <button
              className="sa-cast-bait"
              type="button"
              aria-pressed={baitOn}
              aria-label={`Radish bait, ${baitHeld} left`}
              title="Use one radish per catch for a better chance at rare fish."
              onClick={onToggleBait}
            >
              <StackAcresIcon name="ico-radish" size={18} />
              {baitOn ? "Bait on" : "Bait off"}
            </button>
          )}
        </div>
        <div role="group" aria-label="Fishing depth">
          {FISHING_DEPTHS.map((layer) => (
            <button type="button" key={layer} disabled={tag && layer !== depth} aria-pressed={depth === layer} onClick={() => onDepth(layer)}>
              {DEPTH_LABEL[layer]}
            </button>
          ))}
        </div>
        <span aria-live="polite">
          {tag ? legend.tell : `${night ? "Night" : "Day"} · ${speciesHint(cast.water, depth, night) || "Few feeding here"}`}
        </span>
        <strong>{tag ? `${legend.name} · Release in gold` :
          `${matched ? "✓ " : ""}${SIGNS[cast.spot.depth]} · ${DEPTH_LABEL[cast.spot.depth]}`}</strong>
        <div className="sa-trip-controls">
          <button type="button" onClick={onBack}>Back</button>
          {tag ? <button type="button" onClick={() => track(false)}>Stop tracking</button>
            : <button type="button" onClick={() => dialog.current?.showModal()}>Trips & records</button>}
          {cast.water === "harbour" && !tag && <button type="button" onClick={() => { setSkiff(true); dialog.current?.showModal(); }}>Skiff</button>}
        </div>
        {!tag && (active || run.best > 0 || (heirloom && gear === "rod")) && <small>
          {active ? derbyLine(derby) : [heirloom && gear === "rod" && "Jonah’s cane rod", run.best > 0 && `${run.catches} in a row · ${run.score} pts`].filter(Boolean).join(" · ")}
        </small>}
      </div>
      <dialog ref={dialog} className="sa-trip-panel" aria-label="Fishing trips" onClose={() => setSkiff(false)}>
        {skiff ? <HarbourSkiff angler={angler} onBack={() => dialog.current?.close()} /> : (
          <>
            <div className="sa-trip-actions">
              <h3>{BANKS[cast.bank]}</h3>
              <button type="button" onClick={() => dialog.current?.close()}>Back to cast</button>
            </div>
            <p>Match the depth to the sign. Hold on the water and release in blue for a faster bite, a wider catch zone and 75 extra points before streak bonuses.</p>
            <section>
              <h4>Three-cast derby · {rule.name}</h4>
              <p>Size and accuracy score. {rule.tip}. Escapes count as a cast.</p>
              {derby && <p role="status">{derbyLine(derby)}</p>}
              {!active && <button type="button" onClick={() => {
                update((b) => ({ ...b, derby: { day: cast.day, rounds: [] } }));
                dialog.current?.close();
              }}>Start derby</button>}
            </section>
            <section>
              <h4>{legend.name} · {book.releases[cast.water]?.count ?? 0} releases</h4>
              <p>{legend.story}</p>
              {book.releases[cast.water] && <p>{tagLine(book, cast.water)}</p>}
              {count < LEGEND_UNLOCK ? <p>Land {LEGEND_UNLOCK} kinds here to track · {count}/{LEGEND_UNLOCK}</p> :
                <>
                  <p>{legend.tell} Tag and release for free. Derby paused during tracking.</p>
                  <button type="button" onClick={() => track(true)}>Track {legend.name}</button>
                </>}
            </section>
            <section>
              <h4>Jonah’s cane rod · {heirloom ? "Equipped with rod" : `${kindsCaught(log)}/${HEIRLOOM_UNLOCK} kinds`}</h4>
              <p>{heirloom ? "“My father cut this cane before I could walk. It bends a little further on a run.”" : "Land five kinds of fish to inherit a rod with a wider catch zone."}</p>
              <p>{book.chowders ? "“Good chowder. Next time save me the heel of the loaf.”" : "Bring two trout home for chowder. Check the trophy room for ingredients."}</p>
            </section>
            <small>On this device · Best run {run.best} · Best derby {book.derbyBest}</small>
          </>
        )}
      </dialog>
    </>
  );
}
