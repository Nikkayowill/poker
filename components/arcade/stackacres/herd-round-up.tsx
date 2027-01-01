"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import clsx from "clsx";
import type { Action } from "@/lib/stackacres/farm-actions";
import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import { isHerdStock, isPlaced, type HerdUnit } from "@/lib/stackacres/herd";
import { herdCallSound, refusedSound, setDownSound } from "@/lib/audio/stackacres-sfx";
import type { FarmActionResult } from "./farm-action-result";
import type { StackAcresWorldApi } from "./world-contract";

/**
 * Rounding up the herd on foot (lib/stackacres/herd-mind.ts).
 *
 * "Round up" in the Animals sheet starts it. The farmer walks as he always does,
 * and that is the whole control: the animals move away from him, bunch when he
 * presses them, and stop when he backs off. The bell calls the ones that trust
 * him, and a guard dog holds the far side.
 *
 * The bar teaches one thing at a time, by what is happening: how to push, then
 * how many are together, then that they can be settled. Settling asks the server
 * for a square each (`settle-herd`) and counts as looking in on everyone. Nothing
 * here costs Gold, and there is no way to lose: Stop sends them all back.
 */

/** Matches the scene's own ring (BELL_MS in stackacres-td/scene.ts). */
const BELL_REST_MS = 4200;
const COUNT_EVERY_MS = 350;

interface HerdRoundUpProps {
  /** The farmer is out on a map where animals stand. */
  active: boolean;
  /** Something else is being placed, so the map's taps are taken. */
  busy: boolean;
  area: "homestead" | "empire";
  units: readonly (HerdUnit & { id: string })[];
  dogs: number;
  world: RefObject<StackAcresWorldApi | null>;
  act: (action: Action) => Promise<FarmActionResult>;
}

interface HerdRoundUp {
  /** Starts it. Null where there is nobody to round up. */
  open: (() => void) | null;
  cancel: () => void;
  controls: React.ReactNode;
}

export function useHerdRoundUp({ active, busy, area, units, dogs, world, act }: HerdRoundUpProps): HerdRoundUp {
  /** The map it was started on. The gate between the two farm maps ends it too. */
  const [startedOn, setStartedOn] = useState<"homestead" | "empire" | null>(null);
  const on = startedOn !== null;
  const [count, setCount] = useState({ together: 0, total: 0 });
  const [notice, setNotice] = useState<string | null>(null);
  const [ringing, setRinging] = useState(false);

  const here = useMemo(
    () => units.some((unit) => isHerdStock(unit.stock) && isPlaced(unit) && ((unit.mapTx as number) >= FAR_FIELD_MAP_X) === (area === "empire")),
    [units, area],
  );

  const stop = (settled: readonly string[]) => {
    world.current?.endRoundUp(settled);
    setStartedOn(null);
    setNotice(null);
  };

  // Leaving the map, or picking up something to place, lets them go.
  const running = startedOn === area && active && !busy;
  useEffect(() => {
    if (!on || running) return;
    const timer = window.setTimeout(() => {
      world.current?.endRoundUp([]);
      setStartedOn(null);
      setNotice(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [on, running, world]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const next = world.current?.roundUpCount();
      if (next) setCount((was) => (was.together === next.together && was.total === next.total ? was : next));
    }, COUNT_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [running, world]);

  useEffect(() => {
    if (!ringing) return;
    const timer = window.setTimeout(() => setRinging(false), BELL_REST_MS);
    return () => window.clearTimeout(timer);
  }, [ringing]);

  const start = () => {
    const total = world.current?.startRoundUp() ?? 0;
    if (total === 0) {
      refusedSound();
      return;
    }
    setNotice(null);
    setCount({ together: 0, total });
    setStartedOn(area);
  };

  const ring = () => {
    herdCallSound();
    world.current?.ringBell();
    setNotice(null);
    setRinging(true);
  };

  const settle = (bar: DOMRect | undefined) => {
    const moves = world.current?.settleMoves() ?? [];
    if (moves.length === 0) {
      refusedSound();
      setNotice("Find a patch of clear ground.");
      return;
    }
    setDownSound();
    void act({ action: "settle-herd", moves, area }).then((result) => {
      // The bar has gone by now, so a refusal is said on the map just above where it was.
      if (!result.ok && result.unsaid && bar) world.current?.floatAt({ x: bar.x + bar.width / 2, y: bar.y - 8 }, result.message, "deny");
    });
    stop(moves.map((move) => move.unitId));
  };

  const { together, total } = count;
  const all = total > 0 && together >= total;
  let say: string;
  if (all) say = total === 1 ? "Walk it where you want it, then settle it." : "They're all together. Walk them where you want them, then settle them.";
  else if (together > total / 2) say = `${together} of ${total} together. Go round behind the strays.`;
  else say = `Get behind them and walk. They move away from you.${dogs > 0 ? " Your dog takes the far side." : ""}`;

  return {
    open: active && here && !on ? start : null,
    cancel: () => {
      if (on) stop([]);
    },
    controls: running ? (
      <div className="sa-build-bar" role="toolbar" aria-label="Round-up">
        <p className={clsx("sa-build-say", notice && "is-problem")} role="status">{notice ?? say}</p>
        <div className="sa-build-keys">
          <button type="button" className="sa-sheet-close" disabled={ringing} onClick={ring}>Bell</button>
          <button type="button" className="sa-sheet-close" onClick={(event) => settle(event.currentTarget.closest(".sa-build-bar")?.getBoundingClientRect())}>Settle</button>
          <button type="button" className="sa-sheet-close" onClick={() => stop([])}>Stop</button>
        </div>
      </div>
    ) : null,
  };
}
