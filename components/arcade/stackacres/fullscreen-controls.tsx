"use client";

import { useState } from "react";
import { toggleFullscreen, turnSideways, useCanTurnSideways, useFullscreen } from "./use-fullscreen";

/** Four corners, pointing out to go full screen and in to come back. */
function Corners({ on }: { on: boolean }) {
  return (
    <svg className="sa-fullscreen-icon" aria-hidden="true" viewBox="0 0 12 12" fill="currentColor" shapeRendering="crispEdges">
      <path d={on
        ? "M3 0h2v5H0V3h3zM7 0h2v3h3v2H7zM0 7h5v5H3V9H0zM7 7h5v2H9v3H7z"
        : "M0 0h5v2H2v3H0zM7 0h5v5h-2V2H7zM0 7h2v3h3v2H0zM10 7h2v5H7v-2h3z"} />
    </svg>
  );
}

/** The key beside the farm menu, for a mouse. CSS takes it away while the player is using touch. */
export function StackAcresFullscreenKey() {
  const { offered, on } = useFullscreen();
  if (!offered) return null;
  const label = on ? "Leave full screen" : "Full screen";
  return (
    <button type="button" className="sa-fullscreen-toggle" aria-label={label} title={label} onClick={toggleFullscreen}>
      <Corners on={on} />
    </button>
  );
}

/** The same switch as a line in Settings. */
export function StackAcresFullscreenRow() {
  const { offered, on } = useFullscreen();
  // A phone turned sideways from the rotate screen is in full screen too, and needs a way out.
  if (!offered && !on) return null;
  return (
    <button type="button" className="sa-settings-row" aria-pressed={on} onClick={toggleFullscreen}>
      <Corners on={on} />
      <span className="sa-settings-row-label">Full screen</span>
      <span className="sa-settings-row-value">{on ? "On" : "Off"}</span>
    </button>
  );
}

/** On the rotate screen: turns the farm for a player whose phone will not turn. Gone where the browser cannot. */
export function StackAcresTurnButton({ label }: { label: string }) {
  const can = useCanTurnSideways();
  const [refused, setRefused] = useState(false);
  if (!can) return null;
  if (refused) return <p role="status">This browser can&apos;t turn the farm for you. Turn off rotation lock instead.</p>;
  return (
    <button type="button" className="sa-cta" onClick={() => void turnSideways().then((turned) => setRefused(!turned))}>
      {label}
    </button>
  );
}
