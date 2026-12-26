"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { axeSound, goldSound, toolSound } from "@/lib/audio/stackacres-sfx";
import {
  CHOP,
  SECONDARY,
  TURN_WINDOW,
  turnTimes,
  cookingStyle,
  foldSides,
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
import { dishInputs, dishLabel, platePicture, type DishId } from "@/lib/stackacres/restaurant-menu";
import { machineItemIcon, machineItemLabel } from "@/lib/stackacres/machine-items";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import { RestaurantPicture } from "./grocery-art";

/**
 * Cooking a guest's order by hand, one station at a time: chop to the beat, hold the heat in the band, plate in
 * order (lib/stackacres/restaurant-cooking.ts). It opens as soon as the station is tapped and the round starts
 * when the kitchen says the ticket is yours. Closing it puts the ticket straight back in the queue.
 *
 * What was pressed and when goes to the server, which works out the score that counts. The one shown here comes
 * from the same rules, so there is nothing to wait for.
 */

const MOVES = {
  oven: { name: "Rotate tray", power: "Heat" },
  pot: { name: "Stir", power: "Heat" },
  pan: { name: "Flip", power: "Heat" },
  bowl: { name: "Toss", power: "Mix" },
};

function instructions(dish: DishId, step: CookStep) {
  const style = cookingStyle(dish);
  if (step === "prep") return style === "oven"
    ? "Fold left or right as each arrow reaches the line."
    : "Chop when each ingredient reaches the blade.";
  if (step === "plate") return "Watch each part light up, then repeat the order.";
  const move = MOVES[style];
  return `Hold ${move.power} in the green. ${move.name} when lit (F).`;
}

function Ingredient({ dish, index }: { dish: DishId; index: number }) {
  const inputs = dishInputs(dish);
  const { item } = inputs[index % inputs.length];
  return <StackAcresIcon name={machineItemIcon(item) as PainterName} size={32} />;
}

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
  dish: DishId;
  seed: number;
  onEnd: (presses: number[]) => void;
}

/** How far the marks slide in a second, in px. */
const CHOP_SPEED = 150;

function ChopRound({ dish, seed, onEnd }: RoundProps) {
  const baking = cookingStyle(dish) === "oven";
  const [sides] = useState(() => foldSides(seed));
  const [beats] = useState(() => chopBeats(seed));
  const presses = useRef<number[]>([]);
  const lane = useRef<HTMLDivElement | null>(null);
  const [hit, setHit] = useState<{ n: number; good: boolean; side: number } | null>(null);
  const [cuts, setCuts] = useState<number[]>([]);
  const clock = useRound(
    CHOP.lengthMs,
    (ms) => {
      if (lane.current) lane.current.style.transform = `translateX(${(-ms / 1000) * CHOP_SPEED}px)`;
    },
    () => onEnd(presses.current),
  );
  const chop = (side: number) => {
    const at = clock();
    if (at < 0 || presses.current.length >= MAX_PRESSES) return;
    presses.current.push(at + side * SECONDARY);
    if (baking) toolSound();
    else axeSound();
    const beat = beats.findIndex((beat, i) => !cuts.includes(i) && (!baking || sides[i] === side) && Math.abs(beat - at) <= CHOP.windowMs);
    if (beat >= 0) setCuts([...cuts, beat]);
    setHit((was) => ({ n: (was?.n ?? 0) + 1, good: beat >= 0, side }));
  };
  return (
    <>
      <div className="sa-prep-board" aria-hidden="true">
        <div className="sa-prep-progress">
          {beats.map((beat, i) => <i key={beat} className={cuts.includes(i) ? "is-cut" : ""} />)}
        </div>
        {baking ? (
          <svg viewBox="0 0 260 90" className="sa-prep-art" stroke="#683c2b" strokeWidth="3" strokeLinejoin="round">
            <ellipse cx="130" cy="71" rx="76" ry="11" fill="#974f34" opacity=".45" stroke="none" />
            <g key={hit?.n} className={hit ? "sa-dough-press" : ""}>
              <path fill="#dc903e" d="M59 58Q65 14 126 13T201 56Q201 79 130 77T59 58Z" />
              <path fill="#ffe4a0" d="M61 53Q70 9 132 13Q184 11 197 51Q174 68 124 62Q78 65 61 53Z" />
              <path fill="#fff2c7" d="M76 34Q93 11 137 16Q172 18 181 31Q148 25 128 48Q111 26 76 34Z" stroke="none" />
              <path fill="none" stroke="#c88742" d="M73 43Q98 51 126 48T183 40M124 47Q133 36 150 33" />
            </g>
            {[0,1].map((side) => (
              <g key={side} transform={side ? "translate(260 0) scale(-1 1)" : undefined}>
                <g key={hit?.n} className={hit?.side === side ? "sa-knead" : ""}>
                  <path fill="#ffbf8a" d="M18 73L42 42L54 18Q61 11 64 20L62 28L72 12Q81 9 80 19L75 30L86 20Q96 20 90 31L80 42Q96 34 97 43L76 64L50 79Z" />
                  <path fill="#de7d58" stroke="none" d="M31 65L50 72L70 63L87 48L70 55L56 52L44 63Z"/>
                  <path fill="#ecfaf7" d="M0 78L25 56L57 79L49 94H0Z" />
                </g>
              </g>
            ))}
          </svg>
        ) : (
          <div className="sa-prep-chop">
            <Ingredient dish={dish} index={cuts.length} />
            <svg key={hit?.n} viewBox="0 0 180 80" className={hit ? "sa-cleave" : ""} stroke="#472b23" strokeWidth="3" strokeLinejoin="round">
              <path fill="#803e2a" d="M96 24L165 8Q177 12 172 23L102 41Z" />
              <path fill="#bcd3dc" d="M6 43L102 22L109 54Q42 75 19 67Z" />
              <path fill="#fff" stroke="none" d="M14 47L33 42L22 60ZM47 40L74 34L55 62L30 65Z" />
              <path fill="none" stroke="#fff" d="M23 63Q54 64 103 49" />
              <circle cx="121" cy="26" r="3" fill="#ffe5a8" /><circle cx="155" cy="18" r="3" fill="#ffe5a8" />
            </svg>
            <div className="sa-prep-pile">{cuts.map((i) => <Ingredient key={i} dish={dish} index={i} />)}</div>
          </div>
        )}
        {hit && <strong key={hit.n} className="sa-prep-hit">{hit.good ? "Nice!" : "Miss"}</strong>}
      </div>
      <div className="sa-cook-lane" aria-hidden="true">
        <div ref={lane} className="sa-cook-lane-marks">
          {beats.map((beat, i) => (
            <span key={beat} style={{ left: (beat / 1000) * CHOP_SPEED }}>
              {baking ? (sides[i] ? "→" : "←") : <Ingredient dish={dish} index={i} />}
            </span>
          ))}
        </div>
        <span key={hit?.n ?? 0} className={clsx("sa-cook-knife", hit && (hit.good ? "is-hit" : "is-miss"))} />
      </div>
      <div className="sa-kitchen-keys">
        {(baking ? ["Fold left", "Fold right"] : ["Chop"]).map((label, side) => (
          <button
            key={label}
            type="button"
            autoFocus={side === 0}
            className="sa-cta sa-cook-key"
            onPointerDown={(event) => {
              event.preventDefault();
              chop(side);
            }}
            onKeyDown={(event) => {
              const arrow = baking && (event.key === "ArrowLeft" || event.key === "ArrowRight");
              if (!arrow && !isPressKey(event.key)) return;
              event.preventDefault();
              if (!event.repeat) chop(arrow ? Number(event.key === "ArrowRight") : side);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

function HeatRound({ seed, dish, onEnd }: RoundProps) {
  const style = cookingStyle(dish);
  const move = MOVES[style];
  const [targets] = useState(() => turnTimes(seed));
  const turns = useRef<number[]>([]);
  const [turned, setTurned] = useState<number[]>([]);
  const [cue, setCue] = useState(-1);
  const surface = useRef<HTMLDivElement | null>(null);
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
      setCue(targets.findIndex((at) => Math.abs(now - at) <= TURN_WINDOW));
      if (surface.current) {
        surface.current.style.setProperty("--doneness", String(Math.max(0, now / HEAT.lengthMs)));
        surface.current.style.setProperty("--fire", String(s.level));
      }
      if (band.current) band.current.style.left = `${(target - HEAT.band / 2) * 100}%`;
      if (needle.current) {
        needle.current.style.left = `${s.level * 100}%`;
        needle.current.classList.toggle("is-in", Math.abs(s.level - target) <= HEAT.band / 2);
      }
    },
    () => onEnd([...presses.current, ...turns.current.map((ms) => ms + SECONDARY)]),
  );
  const turn = () => {
    const at = clock();
    if (at < 0 || turns.current.length >= targets.length) return;
    turns.current.push(at);
    setTurned([...turns.current]);
    toolSound();
  };
  const hold = (on: boolean) => {
    if (held.current === on || presses.current.length >= MAX_PRESSES - targets.length) return;
    held.current = on;
    setDown(on);
    presses.current.push(Math.max(0, clock()));
  };
  return (
    <div className="sa-kitchen-heat-stage" onKeyDown={(event) => {
      if (event.key.toLowerCase() === "f" && !event.repeat) {
        event.preventDefault();
        turn();
      }
    }}>
      <div ref={surface} className={`sa-kitchen-scene is-${style}`} aria-hidden="true">
        <div className={clsx("sa-kitchen-vessel", turned.length > 0 && "is-turning")} key={turned.length}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i}>{style === "oven" ? null : <Ingredient dish={dish} index={i} />}</span>
          ))}
        </div>
        {style !== "bowl" && <div className="sa-kitchen-steam"><i /><i /><i /></div>}
        <div className="sa-kitchen-cues">
          {targets.map((target, i) => {
            const hit = turned.some((ms) => Math.abs(ms - target) <= TURN_WINDOW);
            return <b key={target} className={hit ? "is-done" : cue === i ? "is-now" : ""}>{hit ? "✓" : i + 1}</b>;
          })}
        </div>
      </div>
      <div className="sa-cook-heat" aria-hidden="true">
        <span ref={band} className="sa-cook-band" style={{ width: `${HEAT.band * 100}%` }} />
        <span ref={needle} className="sa-cook-needle" />
      </div>
      <div className="sa-kitchen-keys">
        <button
          type="button"
          autoFocus
          className={clsx("sa-cta sa-cook-key", down && "is-held")}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            hold(true);
          }}
          onLostPointerCapture={() => hold(false)}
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
          {move.power}
        </button>
        <button type="button" className={clsx("sa-cta sa-cook-key", cue >= 0 && "is-cued")}
          onClick={turn} disabled={turned.length === targets.length}>
          {move.name} · {targets.length - turned.length}
        </button>
      </div>
    </div>
  );
}

function PlateRound({ seed, onEnd, dish }: RoundProps) {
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
            <Ingredient dish={dish} index={part} />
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
  const title = step === "prep" ? (cookingStyle(dish) === "oven" ? "Fold" : "Chop") : step === "cook" ? "Cook" : "Plate";
  const how = instructions(dish, step);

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
          {(step === "plate" || score !== null) && (
            <div className="sa-cook-pictures">
              {dishInputs(dish).map(({ item, quantity }, index) => (
                <span key={item} title={machineItemLabel(item, quantity)}>
                  <Ingredient dish={dish} index={index} /> ×{quantity}
                </span>
              ))}
              <RestaurantPicture name={platePicture(dish)} width={64} height={48} />
            </div>
          )}
          <p className="sa-grocery-intro" role="status">
            {score === null ? how : `${verdict(score)}: ${Math.round(score * 100)}%`}
          </p>
          {score === null && <div className="sa-cook-round">
            {round !== null && (
              <Round
                dish={dish}
                seed={round}
                onEnd={(presses) => {
                  const got = cookScore(step, round, presses, dish);
                  if (got >= 0.65) goldSound();
                  setScore(got);
                  onDone(presses);
                }}
              />
            )}
          </div>}
        </div>
      </section>
    </div>
  );
}
