"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { axeSound, goldSound, toolSound } from "@/lib/audio/stackacres-sfx";
import {
  CHOP,
  HEAT,
  MAX_PRESSES,
  PLATE,
  PLATE_PARTS,
  chopBeats,
  cookScore,
  heatStep,
  heatTarget,
  plateOrder,
  type CookStep,
} from "@/lib/stackacres/restaurant-cooking";
import { dishLabel, type DishId } from "@/lib/stackacres/restaurant-menu";
import { RestaurantPicture } from "./grocery-art";

/**
 * Cooking a guest's order by hand, one station at a time: chop to the beat, hold the heat in the band, plate in
 * order (lib/stackacres/restaurant-cooking.ts). It opens as soon as the station is tapped and the round starts
 * when the kitchen says the ticket is yours. Closing it puts the ticket straight back in the queue.
 *
 * What was pressed and when goes to the server, which works out the score that counts. The one shown here comes
 * from the same rules, so there is nothing to wait for.
 */

const STEPS: Readonly<Record<CookStep, { title: string; how: string; picture: string }>> = {
  prep: { title: "Chop", how: "Tap as each mark reaches the knife.", picture: "prep-board" },
  cook: { title: "Cook", how: "Hold to turn the heat up, let go to turn it down. Stay in the green.", picture: "stove-on" },
  plate: { title: "Plate", how: "Watch the order, then tap it back.", picture: "pass-counter" },
};
/** A breath between the round appearing and its clock starting. */
const READY_MS = 700;
const RESULT_MS = 900;

/** Runs `frame` with the ms since the round began until `lengthMs`, then `end` once. */
function useRound(lengthMs: number, frame: (ms: number) => void, end: () => void) {
  const began = useRef(0);
  const calls = useRef({ frame, end });
  useEffect(() => {
    calls.current = { frame, end };
  });
  useEffect(() => {
    began.current = performance.now() + READY_MS;
    let raf = 0;
    const tick = () => {
      const ms = performance.now() - began.current;
      calls.current.frame(Math.min(ms, lengthMs));
      if (ms >= lengthMs) calls.current.end();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lengthMs]);
  return () => Math.round(performance.now() - began.current);
}

const isPressKey = (key: string) => key === " " || key === "Enter";

interface RoundProps {
  seed: number;
  onEnd: (presses: number[]) => void;
}

/** How far the marks slide in a second, in px. */
const CHOP_SPEED = 150;

function ChopRound({ seed, onEnd }: RoundProps) {
  const [beats] = useState(() => chopBeats(seed));
  const presses = useRef<number[]>([]);
  const lane = useRef<HTMLDivElement | null>(null);
  const [hit, setHit] = useState<{ n: number; good: boolean } | null>(null);
  const clock = useRound(
    CHOP.lengthMs,
    (ms) => {
      if (lane.current) lane.current.style.transform = `translateX(${(-ms / 1000) * CHOP_SPEED}px)`;
    },
    () => onEnd(presses.current),
  );
  const chop = () => {
    const at = clock();
    if (at < 0 || presses.current.length >= MAX_PRESSES) return;
    presses.current.push(at);
    axeSound();
    setHit((was) => ({ n: (was?.n ?? 0) + 1, good: beats.some((beat) => Math.abs(beat - at) <= CHOP.windowMs) }));
  };
  return (
    <>
      <div className="sa-cook-lane" aria-hidden="true">
        <div ref={lane} className="sa-cook-lane-marks">
          {beats.map((beat) => (
            <span key={beat} style={{ left: (beat / 1000) * CHOP_SPEED }} />
          ))}
        </div>
        <span key={hit?.n ?? 0} className={clsx("sa-cook-knife", hit && (hit.good ? "is-hit" : "is-miss"))} />
      </div>
      <button
        type="button"
        autoFocus
        className="sa-cta sa-cook-key"
        onPointerDown={(event) => {
          event.preventDefault();
          chop();
        }}
        onKeyDown={(event) => {
          if (!isPressKey(event.key)) return;
          event.preventDefault();
          if (!event.repeat) chop();
        }}
      >
        Chop
      </button>
    </>
  );
}

function HeatRound({ seed, onEnd }: RoundProps) {
  const presses = useRef<number[]>([]);
  const held = useRef(false);
  const [down, setDown] = useState(false);
  const sim = useRef({ ms: 0, level: 0.3, next: 0, held: false });
  const band = useRef<HTMLSpanElement | null>(null);
  const needle = useRef<HTMLSpanElement | null>(null);
  const clock = useRound(
    HEAT.lengthMs,
    (now) => {
      // Stepped the way the server will step it, so the needle on screen is the needle that is scored.
      const s = sim.current;
      for (; s.ms <= now && s.ms < HEAT.lengthMs; s.ms += HEAT.stepMs) {
        while (s.next < presses.current.length && presses.current[s.next] <= s.ms) {
          s.held = !s.held;
          s.next += 1;
        }
        s.level = heatStep(s.level, s.held);
      }
      const target = heatTarget(seed, Math.max(0, now));
      if (band.current) band.current.style.left = `${(target - HEAT.band / 2) * 100}%`;
      if (needle.current) {
        needle.current.style.left = `${s.level * 100}%`;
        needle.current.classList.toggle("is-in", Math.abs(s.level - target) <= HEAT.band / 2);
      }
    },
    () => onEnd(presses.current),
  );
  const hold = (on: boolean) => {
    if (held.current === on || presses.current.length >= MAX_PRESSES) return;
    held.current = on;
    setDown(on);
    presses.current.push(Math.max(0, clock()));
  };
  return (
    <>
      <div className="sa-cook-heat" aria-hidden="true">
        <span ref={band} className="sa-cook-band" style={{ width: `${HEAT.band * 100}%` }} />
        <span ref={needle} className="sa-cook-needle" />
      </div>
      <button
        type="button"
        autoFocus
        className={clsx("sa-cta sa-cook-key", down && "is-held")}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          hold(true);
        }}
        onPointerUp={() => hold(false)}
        onPointerCancel={() => hold(false)}
        onKeyDown={(event) => {
          if (!isPressKey(event.key)) return;
          event.preventDefault();
          hold(true);
        }}
        onKeyUp={(event) => {
          if (isPressKey(event.key)) hold(false);
        }}
        onBlur={() => hold(false)}
      >
        Heat
      </button>
    </>
  );
}

function PlateRound({ seed, onEnd }: RoundProps) {
  const [order] = useState(() => plateOrder(seed));
  /** Which part of the order is lit while it is shown, then -1 once it is the player's turn. */
  const [showing, setShowing] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const ended = useRef(false);
  const finish = (presses: number[]) => {
    if (ended.current) return;
    ended.current = true;
    onEnd(presses);
  };
  useRound(
    PLATE.lengthMs,
    (ms) => {
      const next = ms < 0 ? null : ms >= PLATE.showMs ? -1 : Math.floor(ms / (PLATE.showMs / PLATE.parts));
      setShowing(next);
    },
    () => finish(picked),
  );
  const yours = showing === -1;
  const lit = showing !== null && showing >= 0 ? order[showing] : null;
  const pick = (part: number) => {
    if (!yours || picked.includes(part)) return;
    toolSound();
    const next = [...picked, part];
    setPicked(next);
    if (next.length === PLATE.parts) finish(next);
  };
  return (
    <div className="sa-cook-parts" role="group" aria-label={yours ? "Tap the order back" : "Watch the order"}>
      {PLATE_PARTS.map((label, part) => {
        const place = picked.indexOf(part);
        return (
          <button key={label} type="button" className={clsx("sa-cook-part", lit === part && "is-lit", place >= 0 && "is-picked")} disabled={!yours || place >= 0} onClick={() => pick(part)}>
            <strong>{lit === part ? (showing ?? 0) + 1 : place >= 0 ? place + 1 : ""}</strong>
            {label}
          </button>
        );
      })}
    </div>
  );
}

const ROUNDS: Readonly<Record<CookStep, (props: RoundProps) => ReactNode>> = { prep: ChopRound, cook: HeatRound, plate: PlateRound };

const verdict = (score: number) => (score >= 0.9 ? "Perfect" : score >= 0.65 ? "Well done" : score >= 0.35 ? "Not bad" : "It'll do");

export function RestaurantCookGame({
  step,
  dish,
  seed,
  onDone,
  onClose,
}: {
  step: CookStep;
  dish: DishId;
  /** The round to play, or null until the ticket is the player's. */
  seed: number | null;
  /** The round is over: these are the presses to hand in. */
  onDone: (presses: number[]) => void;
  /** Walked away before the end, or finished looking at the result. */
  onClose: () => void;
}) {
  // The close button isn't given the focus: Space and Enter play the round, and must not put the ticket back.
  const { onBackdropMouseDown } = useModalDismiss(onClose);
  const [score, setScore] = useState<number | null>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (score === null) return;
    const timer = window.setTimeout(() => close.current(), RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [score]);
  // The round being played, held so a later answer can't restart it.
  const [round, setRound] = useState(seed);
  if (round === null && seed !== null) setRound(seed);
  const Round = ROUNDS[step];
  const { title, how, picture } = STEPS[step];

  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card sa-cook" role="dialog" aria-modal="true" aria-label={`${title}: ${dishLabel(dish)}`}>
        <header className="sa-store-head">
          <h2>
            {title}: {dishLabel(dish)}
          </h2>
          <button type="button" className="sa-store-close" aria-label="Put it back" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel sa-cook-panel">
          <div className="sa-cook-pictures">
            <RestaurantPicture name={picture} width={96} height={64} />
            <RestaurantPicture name={`plate-${dish}`} width={64} height={48} />
          </div>
          <p className="sa-grocery-intro" role="status">
            {score === null ? how : `${verdict(score)}: ${Math.round(score * 100)}%`}
          </p>
          <div className="sa-cook-round">
            {round !== null && score === null && (
              <Round
                seed={round}
                onEnd={(presses) => {
                  const got = cookScore(step, round, presses);
                  if (got >= 0.65) goldSound();
                  setScore(got);
                  onDone(presses);
                }}
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
