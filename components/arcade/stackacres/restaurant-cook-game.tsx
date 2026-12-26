"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { goldSound, kitchenHeatSound, kitchenPlateSound, kitchenPrepSound, kitchenTurnSound } from "@/lib/audio/stackacres-sfx";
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
import { dishInputs, dishLabel, type DishId } from "@/lib/stackacres/restaurant-menu";
import { machineItemIcon, machineItemLabel } from "@/lib/stackacres/machine-items";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import Image from "next/image";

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

function DishArt({ dish }: { dish: DishId }) {
  return <Image className="sa-dish-art" src={`/stackacres/kitchen/${dish}.webp`} alt="" width={128} height={128} unoptimized loading="eager" />;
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

/** A fresh keyed burst restarts even on consecutive presses of the same button. */
function KitchenBurst({ kind }: { kind: "flour" | "slice" | "star" }) {
  return (
    <span className={`sa-kitchen-burst is-${kind}`} aria-hidden="true">
      <i /><i /><i /><i /><i /><i />
    </span>
  );
}

function ChopRound({ dish, seed, onEnd }: RoundProps) {
  const baking = cookingStyle(dish) === "oven";
  const [sides] = useState(() => foldSides(seed));
  const [beats] = useState(() => chopBeats(seed));
  const presses = useRef<number[]>([]);
  const lane = useRef<HTMLDivElement | null>(null);
  const [hit, setHit] = useState<{ n: number; good: boolean; perfect: boolean; side: number } | null>(null);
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
    const beat = beats.findIndex((beat, i) => !cuts.includes(i) && (!baking || sides[i] === side) && Math.abs(beat - at) <= CHOP.windowMs);
    const perfect = beat >= 0 && Math.abs(beats[beat] - at) <= CHOP.perfectMs;
    kitchenPrepSound(baking, perfect);
    if (beat >= 0) setCuts([...cuts, beat]);
    setHit((was) => ({ n: (was?.n ?? 0) + 1, good: beat >= 0, perfect, side }));
  };
  return (
    <>
      <div className="sa-prep-board" aria-hidden="true">
        <div className="sa-prep-progress">
          {beats.map((beat, i) => <i key={beat} className={cuts.includes(i) ? "is-cut" : ""} />)}
        </div>
        {baking ? (
          <div className="sa-prep-art" key={`fold-${hit?.n}`}>
            <div className={clsx("sa-dough", hit && "sa-dough-press")} />
            {[0, 1].map((side) => (
              <div key={side} className="sa-chef-arm">
                <div className={clsx("sa-chef-hand", hit?.side === side && "sa-knead")} />
              </div>
            ))}
          </div>
        ) : (
          <div className="sa-prep-chop">
            <Ingredient dish={dish} index={cuts.length} />
            <div key={hit?.n} className={clsx("sa-chef-knife", hit && "sa-cleave")} />
            <div className="sa-prep-pile">{cuts.map((i) => <Ingredient key={i} dish={dish} index={i} />)}</div>
          </div>
        )}
        {hit?.good && <KitchenBurst key={`bits-${hit.n}`} kind={baking ? "flour" : "slice"} />}
        {hit?.perfect && <KitchenBurst key={`stars-${hit.n}`} kind="star" />}
        {hit && <strong key={hit.n} className={clsx("sa-prep-hit", hit.perfect && "is-perfect")}>
          {hit.perfect ? "Perfect!" : hit.good ? "Nice!" : "Miss"}
        </strong>}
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
  const lastHiss = useRef(-Infinity);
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
      // Schedule short grains on the round clock. Releasing or closing leaves no running loop.
      if (s.held && now - lastHiss.current >= 360 - 140 * s.level) {
        kitchenHeatSound(style, s.level);
        lastHiss.current = now;
      }
      setCue(targets.findIndex((at) => Math.abs(now - at) <= TURN_WINDOW &&
        !turns.current.some((ms) => Math.abs(ms - at) <= TURN_WINDOW)));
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
    const fresh = targets.some((target) => Math.abs(at - target) <= TURN_WINDOW &&
      !turns.current.some((ms) => Math.abs(ms - target) <= TURN_WINDOW));
    kitchenTurnSound(style, fresh);
    turns.current.push(at);
    setTurned([...turns.current]);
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
      <div ref={surface} className={clsx("sa-kitchen-scene", `is-${style}`, down && "is-heating")} aria-hidden="true">
        <div className={clsx("sa-kitchen-vessel", turned.length > 0 && "is-turning")} key={turned.length}>
          <DishArt dish={dish} />
          {style === "pan" && turned.length > 0 && <span className="sa-fillet" />}
          {style === "pot" && <span className="sa-simmer"><i /><i /><i /></span>}
          {style === "pot" && turned.length > 0 && <span className="sa-stir-spoon" />}
          {style === "bowl" && turned.length > 0 && <span className="sa-salad-toss">
            {[0, 1, 2].map((index) => <span key={index}><Ingredient dish={dish} index={index} /></span>)}
          </span>}
        </div>
        {(style === "pan" || style === "pot") && <span className="sa-burner"><i /><i /><i /></span>}
        {style === "oven" && <span className="sa-oven-embers"><i /><i /><i /></span>}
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
  const parts = [
    <span key="base" className="sa-empty-plate" />,
    <DishArt key="main" dish={dish} />,
    <Ingredient key="side" dish={dish} index={0} />,
    dishInputs(dish).length === 1
      ? <StackAcresIcon key="garnish" name="flower2" size={32} />
      : <Ingredient key="garnish" dish={dish} index={1} />,
  ];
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
  useEffect(() => {
    if (lit !== null) kitchenPlateSound(lit, true);
  }, [lit]);
  const pick = (part: number) => {
    if (!yours || picked.includes(part)) return;
    kitchenPlateSound(part, false);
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
            <span className="sa-plate-piece">{parts[part]}</span>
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
            <div className={clsx("sa-cook-pictures", score !== null && "is-served")}>
              {score !== null && score >= .65 && <KitchenBurst kind="star" />}
              {dishInputs(dish).map(({ item, quantity }, index) => (
                <span key={item} title={machineItemLabel(item, quantity)}>
                  <Ingredient dish={dish} index={index} /> ×{quantity}
                </span>
              ))}
              <DishArt dish={dish} />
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
