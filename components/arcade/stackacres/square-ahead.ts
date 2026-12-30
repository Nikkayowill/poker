import type { BeltTool } from "@/lib/stackacres/toolbelt";
import type { NO_PLAN } from "@/lib/stackacres/smart-action";
import type { FrontProbe } from "./world-contract";

/**
 * The square in front of the farmer, held outside React's state.
 *
 * The map reports a new one on every square walked. As state it re-ran the whole farm screen five or six times a
 * second, nearly always to show the same Use key. Here the screen reads it with `useSyncExternalStore` and renders
 * again only when what it makes of the square has changed.
 */
export interface SquareAhead {
  get: () => FrontProbe | null;
  set: (probe: FrontProbe | null) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createSquareAhead(): SquareAhead {
  let probe: FrontProbe | null = null;
  let telling = false;
  const listeners = new Set<() => void>();
  const tell = () => {
    telling = false;
    for (const listener of [...listeners]) listener();
  };
  return {
    get: () => probe,
    set: (next) => {
      probe = next;
      if (telling) return;
      // The map calls this in the middle of drawing a frame, and a change seen through `useSyncExternalStore` is
      // rendered on the spot. Told at once, the screen's render landed inside that frame and made it a long one.
      // A read in the meantime already gets the new square.
      telling = true;
      setTimeout(tell, 0);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** What the Use key would do on the square ahead, and which tools would do something there. */
export interface AheadPlan {
  smart: typeof NO_PLAN;
  live: ReadonlySet<BeltTool>;
}

export function samePlan(a: AheadPlan, b: AheadPlan): boolean {
  if (a === b) return true;
  const { smart: x } = a;
  const { smart: y } = b;
  if (x.kind !== y.kind || x.tier !== y.tier || x.tool !== y.tool || x.world !== y.world || x.word !== y.word || x.icon !== y.icon) return false;
  if (a.live.size !== b.live.size) return false;
  for (const tool of a.live) if (!b.live.has(tool)) return false;
  return true;
}

/**
 * Reads the plan for the square ahead, handing back the very same object while the plan is unchanged, which is what
 * tells React there is nothing to render. `planFor` must belong to the farm as it is now: make a new reader whenever
 * the farm changes, and the first read works the plan out afresh.
 */
export function planReader(ahead: SquareAhead, planFor: (probe: FrontProbe | null) => AheadPlan): () => AheadPlan {
  let readFor: FrontProbe | null | undefined;
  let plan: AheadPlan | null = null;
  return () => {
    const probe = ahead.get();
    if (plan && probe === readFor) return plan;
    const next = planFor(probe);
    readFor = probe;
    if (!plan || !samePlan(plan, next)) plan = next;
    return plan;
  };
}
