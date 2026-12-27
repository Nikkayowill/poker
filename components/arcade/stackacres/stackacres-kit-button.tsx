"use client";

import clsx from "clsx";
import { useRef } from "react";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";

const LONG_PRESS_MS = 420;

export function StackAcresKitButton({
  seedIcon,
  canCycle,
  open,
  away,
  onCycle,
  onToggle,
}: {
  seedIcon: PainterName | null;
  canCycle: boolean;
  open: boolean;
  away: boolean;
  onCycle: () => void;
  onToggle: () => void;
}) {
  const timer = useRef<number | null>(null);
  const long = useRef(false);

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <button
      type="button"
      className={clsx("sa-kit-key", { "is-open": open, "is-away": away })}
      data-tour="sa-kit-key"
      aria-label={canCycle ? "Next seed. Hold for the kit." : "Kit"}
      aria-haspopup="true"
      aria-expanded={open}
      tabIndex={away ? -1 : 0}
      onPointerDown={() => {
        long.current = false;
        clear();
        timer.current = window.setTimeout(() => {
          long.current = true;
          timer.current = null;
          onToggle();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onClick={(event) => {
        if (long.current) {
          long.current = false;
          event.preventDefault();
          return;
        }
        if (canCycle) onCycle();
        else onToggle();
      }}
    >
      {seedIcon ? (
        <>
          <StackAcresMuiIcon name="pouch" />
          <StackAcresIcon name={seedIcon} size={14} className="sa-belt-crop" />
        </>
      ) : (
        <StackAcresMuiIcon name="bag" />
      )}
      {canCycle && <span className="sa-kit-key-pip" aria-hidden="true" />}
    </button>
  );
}
