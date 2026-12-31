import { useLayoutEffect, useRef, useState } from "react";
import { BookOpen, CloudRain, Moon, Sailboat, Sun, X } from "lucide-react";
import { clockLabel } from "@/lib/stackacres/clock";
import type { CastSide } from "@/lib/stackacres-td/fishing-cast";
import { kindsCaught } from "@/lib/stackacres/fish-log";
import { HEIRLOOM_UNLOCK, LEGENDS, LEGEND_UNLOCK, SIGNS, derbyLine, derbyOf, speciesHint, tagLine, waterCount, type Angler } from "@/lib/stackacres/fishing-trips";
import { HarbourSkiff } from "./harbour-skiff";
import { DEPTH_LABEL, FISHING_DEPTHS, isFishingNight, type FishingDepth } from "@/lib/stackacres/fishing";
import type { FishingRun } from "@/lib/stackacres/fishing-score";
import { WATER_TOOLS, BELT_TOOL_DEFS, type FishingGear } from "@/lib/stackacres/toolbelt";
import { DailyFishingCard } from "../stackacres/daily-fishing";
import { fishingBankLabel } from "../stackacres/fishing-bank-label";
import { StackAcresIcon } from "../stackacres/stackacres-icon";
import { StackAcresMuiIcon } from "../stackacres/stackacres-mui-icon";
import type { CastOut } from "../stackacres/world-contract";
import { StackAcresUseKey } from "./use-key";

const bearings = { left: "West", up: "North", right: "East", down: "South" } as const;

export function FishingSetup({ onHeight, onSide, onAbort, onCast, cast, angler, onTrack, onBack, gear, depth, run, baitHeld, baitOn, onToggleBait, onGear, onDepth }: {
  cast: CastOut;
  onSide: (side: CastSide) => void;
  onHeight: (height: number) => void;
  onCast: (down: boolean) => void;
  onAbort: () => void;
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
  const bank = fishingBankLabel(cast.bank, cast.water);
  const kit = useRef<HTMLDialogElement>(null);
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
  const panel = useRef<HTMLDivElement>(null);
  const Weather = cast.rain ? CloudRain : night ? Moon : Sun;
  const blocked = !cast.directions.length;
  const advice = blocked ? "Too shallow · Try the rod" : tag ? legend.name
    : matched ? `${SIGNS[depth]} · Depth matched` : `${SIGNS[cast.spot.depth]} · Try ${DEPTH_LABEL[cast.spot.depth]}`;
  useLayoutEffect(() => {
    const box = panel.current;
    if (!box) return;
    const measure = () => onHeight(box.offsetHeight + parseFloat(getComputedStyle(box).bottom));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [onHeight]);
  function openTrips(boat: boolean) {
    kit.current?.close();
    setSkiff(boat);
    dialog.current?.showModal();
  }
  function track(on: boolean) {
    if (on) onDepth(legend.depth);
    onTrack(on);
    dialog.current?.close();
  }
  return (
    <>
      <div ref={panel} className="sa-cast-gear" role="region" aria-label="Fishing">
        <div className="sa-cast-note">
          <button type="button" aria-label="Back" title="Leave fishing" onClick={onBack}><X size={18} aria-hidden /></button>
          <div role="status">
            <strong>{blocked ? "Try the rod" : tag ? legend.name : active ? derbyLine(derby) : "Hold to cast"}</strong>
            <span>{blocked ? "Net needs space" : `${bearings[cast.side]} · ${DEPTH_LABEL[depth]}${matched || tag ? "" : ` · Try ${DEPTH_LABEL[cast.spot.depth]}`}`}</span>
          </div>
        </div>
        <button type="button" className="sa-kit-key" aria-label="Fishing kit" title="Fishing kit" aria-haspopup="dialog"
          onClick={() => { onAbort(); kit.current?.showModal(); }}>
          <StackAcresMuiIcon name="bag" />
        </button>
        {!blocked && <StackAcresUseKey onHeld={onCast} onAbort={onAbort} label="Hold to cast" word="Cast" icon={gear} idle={false} />}

        <dialog ref={kit} className="sa-tackle" aria-label="Fishing kit"
          onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) kit.current?.close();
          }}>
          <header>
            <strong>{bank}</strong>
            <span><Weather size={15} aria-hidden />{clockLabel(cast.hour)}</span>
            <button type="button" onClick={() => kit.current?.close()}>Done</button>
          </header>
          <div role="group" aria-label="Fishing gear">
            {WATER_TOOLS.map((tool) => (
              <button key={tool} type="button" aria-pressed={gear === tool} onClick={() => onGear(tool)}>
                <StackAcresMuiIcon name={tool} />{BELT_TOOL_DEFS[tool].label}
              </button>
            ))}
            {!tag && baitHeld > 0 && (
              <button type="button" aria-pressed={baitOn} aria-label={`Radish bait, ${baitHeld} left`}
                title="Use one radish per catch for a better chance at rare fish" onClick={onToggleBait}>
                <StackAcresIcon name="ico-radish" size={20} />Bait {baitHeld}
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
          <div className="sa-water-reading" aria-live="polite">
            <strong>{advice}</strong>
            <span>{tag ? legend.tell : speciesHint(cast.water, depth, night) || "Few feeding here"}</span>
          </div>
          <footer>
            {cast.directions.length > 1 && (
              <select aria-label="Cast direction" value={cast.side} onChange={(e) => onSide(e.target.value as CastSide)}>
                {cast.directions.map((side) => <option key={side} value={side}>{bearings[side]}</option>)}
              </select>
            )}
            {tag ? <button type="button" onClick={() => { kit.current?.close(); track(false); }}>Stop tracking</button> : <>
              {cast.water === "harbour" && <button type="button" onClick={() => openTrips(true)}>
                <Sailboat size={16} aria-hidden /> Skiff
              </button>}
              <button type="button" onClick={() => openTrips(false)} aria-label="Trips & records">
                <BookOpen size={16} aria-hidden /> Trips
              </button>
            </>}
          </footer>
        </dialog>
      </div>
      <dialog ref={dialog} className="sa-trip-panel" aria-label="Fishing trips" onClose={() => setSkiff(false)}>
        {skiff ? <HarbourSkiff angler={angler} onBack={() => dialog.current?.close()} /> : (
          <>
            <div className="sa-trip-actions">
              <h3>{bank}</h3>
              <button type="button" onClick={() => dialog.current?.close()}>Back to cast</button>
            </div>
            <p>Match the depth to the sign. Hold on the water and release in blue for a faster bite, a wider catch zone and 75 extra points before streak bonuses.</p>
            <DailyFishingCard book={book} log={log} />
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
            <small>Best run on this device {run.best} · Best derby {book.derbyBest}</small>
          </>
        )}
      </dialog>
    </>
  );
}
