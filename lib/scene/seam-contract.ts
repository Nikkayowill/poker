/** The shape of `window.__stackchipsScene`, which the e2e specs read. */
export interface StackchipsSceneSeam {
  chips: () => Array<{ x: number; y: number }>;
  pileSize: () => number;
  seat: (slot: number) => { x: number; y: number };
  betSpot: (slot: number) => { x: number; y: number };
  roomScale: () => number;
  roomFelt: () => { width: number; height: number };
  roomLift: () => number;
  lastFunnel: () => number[];
  /** Pending work, not recent paint: under software rendering a recency window called a running animation settled. */
  awake: () => boolean;
  framesRendered: () => number;
}

declare global {
  interface Window {
    __stackchipsScene?: StackchipsSceneSeam;
  }
}
