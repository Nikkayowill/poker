import { DEPTH_LABEL, FISH, FISH_DEPTH, FISHING_DEPTHS, fishInWater, isFishingNight, type FishingDepth } from "@/lib/stackacres/fishing";
import type { FishingRun } from "@/lib/stackacres/fishing-score";
import { WATER_TOOLS, BELT_TOOL_DEFS, type FishingGear } from "@/lib/stackacres/toolbelt";
import { StackAcresIcon } from "../stackacres/stackacres-icon";
import { StackAcresMuiIcon } from "../stackacres/stackacres-mui-icon";
import type { CastOut } from "../stackacres/world-contract";

export function FishingSetup({ cast, gear, depth, run, baitHeld, baitOn, onToggleBait, onGear, onDepth }: {
  cast: CastOut;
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
  const active = fishInWater(cast.water).filter((s) =>
    FISH_DEPTH[s] === depth && FISH[s].when !== (night ? "day" : "night"),
  );
  return (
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
        {baitHeld > 0 && (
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
          <button type="button" key={layer} aria-pressed={depth === layer} onClick={() => onDepth(layer)}>
            {DEPTH_LABEL[layer]}
          </button>
        ))}
      </div>
      <span aria-live="polite">{night ? "Night" : "Day"} · {active.map((s) => FISH[s].label).join(", ")}</span>
      {run.best > 0 && <strong>{run.catches} in a row · {run.score} pts · Best {run.best}</strong>}
    </div>
  );
}
