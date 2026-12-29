"use client";

import clsx from "clsx";
import type { CSSProperties } from "react";
import { PATH_KINDS, PATH_KIND_DEFS, floorSwatchFrame, type PathKind } from "@/lib/stackacres/cobblestone";

const FRAMES_ACROSS = 16;

function swatch(kind: PathKind): CSSProperties {
  const frame = floorSwatchFrame(kind);
  return {
    "--swatch-x": frame % FRAMES_ACROSS,
    "--swatch-y": Math.floor(frame / FRAMES_ACROSS),
  } as CSSProperties;
}

interface StackAcresPlacingStripProps {
  held: PathKind;
  stone: number;
  onPick: (kind: PathKind) => void;
  onDone: () => void;
}

/** Which tile is in hand while laying paths, and the way to put it away. Cobblestone shows the Stone held. */
export function StackAcresPlacingStrip({ held, stone, onPick, onDone }: StackAcresPlacingStripProps) {
  const def = PATH_KIND_DEFS[held];
  return (
    <div className="sa-placing">
      <div className="sa-placing-head">
        <strong>{def.label}</strong>
        {def.stone > 0 && <span>{stone} Stone</span>}
        <button type="button" className="sa-placing-done" onClick={onDone}>
          Done
        </button>
      </div>
      <div className="sa-placing-row" role="radiogroup" aria-label="Path tile">
        {PATH_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={kind === held}
            aria-label={PATH_KIND_DEFS[kind].label}
            title={PATH_KIND_DEFS[kind].label}
            className={clsx("sa-placing-tile", { "is-held": kind === held })}
            onClick={(event) => {
              // The row stays open, so after a mouse or finger press Space must go back to working the ground.
              if (event.detail > 0) event.currentTarget.blur();
              onPick(kind);
            }}
          >
            <span style={swatch(kind)} />
          </button>
        ))}
      </div>
    </div>
  );
}
