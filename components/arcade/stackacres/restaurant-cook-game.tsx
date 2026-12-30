"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { goldSound, kitchenHeatSound, kitchenPlateSound, kitchenPrepSound, kitchenTurnSound } from "@/lib/audio/stackacres-sfx";
import {
  CHOP,
  FINISH,
  finishPosition,
  finishTarget,
  platingScore,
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
  verdictWord,
  type CookStep,
} from "@/lib/stackacres/restaurant-cooking";
import { roundNote } from "@/lib/stackacres/cooking-feedback";
import { EXPRESS_MS, STATIONS, guestName, guestRequest } from "@/lib/stackacres/restaurant-chef";
import type { Ticket } from "@/lib/stackacres/restaurant-shift";
import { dishInputs, dishLabel, type DishId } from "@/lib/stackacres/restaurant-menu";
import { machineItemIcon, machineItemLabel } from "@/lib/stackacres/machine-items";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import Image from "next/image";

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
  return <>Hold {move.power} in the green. {move.name} when lit<span className="sa-cook-key-hint"> (F)</span>.</>;
}

function DishArt({ dish }: { dish: DishId }) {
  return <Image className="sa-dish-art" src={`/stackacres/kitchen/${dish}.webp`} alt="" width={128} height={128} unoptimized loading="eager" />;
}

function Ingredient({ dish, index }: { dish: DishId; index: number }) {
  const inputs = dishInputs(dish);
  const { item } = inputs[index % inputs.length];
  return <StackAcresIcon name={machineItemIcon(item) as PainterName} size={32} />;
}

const READY_MS = 700;
/** Long enough to read what to do, the first time a cook meets a round. */
const FIRST_READY_MS = 2600;
const RESULT_MS = 900;

function roundKey(dish: DishId, step: CookStep): string {
  return `sa-cooked:${step === "plate" ? step : `${step}:${cookingStyle(dish)}`}`;
}

function readyMsFor(key: string): number {
  try {
    return window.localStorage.getItem(key) ? READY_MS : FIRST_READY_MS;
  } catch {
    return READY_MS;
  }
}

function markCooked(key: string): void {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Private browsing: the longer start just comes again.
  }
}

function useRound(key: string, lengthMs: number, frame: (ms: number) => void, end: () => void) {
  const [readyMs] = useState(() => readyMsFor(key));
  // Not started, so a tap that beats the clock reads as early and not as a miss.
  const began = useRef(Number.POSITIVE_INFINITY);
  const calls = useRef({ frame, end });
  useEffect(() => {
    calls.current = { frame, end };
  });
  useEffect(() => {
    began.current = performance.now() + readyMs;
    let raf = 0;
    const tick = () => {
      const ms = performance.now() - began.current;
      calls.current.frame(Math.min(ms, lengthMs));
      if (ms >= lengthMs) calls.current.end();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lengthMs, readyMs]);
  return () => Math.round(performance.now() - began.current);
}

const isPressKey = (key: string) => key === " " || key === "Enter";

interface RoundProps {
  dish: DishId;
  seed: number;
  service?: { ticket: Ticket; now: number; hints: number };
  onFinishStart?: () => void;
  onEnd: (presses: number[]) => void;
}

const CHOP_SPEED = 150;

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
  const [early, setEarly] = useState(false);
  const clock = useRound(
    roundKey(dish, "prep"),
    CHOP.lengthMs,
    (ms) => {
      if (lane.current) lane.current.style.transform = `translateX(${(-ms / 1000) * CHOP_SPEED}px)`;
    },
    () => onEnd(presses.current),
  );
  const chop = (side: number) => {
    const at = clock();
    if (at < 0) {
      setEarly(true);
      return;
    }
    if (presses.current.length >= MAX_PRESSES) return;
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
        {early && !hit && <strong className="sa-prep-hit">Get ready…</strong>}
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

function HeatRound({ seed, dish, onEnd, service }: RoundProps) {
  const style = cookingStyle(dish);
  const move = MOVES[style];
  const [targets] = useState(() => turnTimes(seed));
  const turns = useRef<number[]>([]);
  const [turned, setTurned] = useState<number[]>([]);
  const [run, setRun] = useState(0);
  const [expired, setExpired] = useState(0);
  const [cue, setCue] = useState(-1);
  const surface = useRef<HTMLDivElement | null>(null);
  const presses = useRef<number[]>([]);
  const held = useRef(false);
  const [down, setDown] = useState(false);
  const lastHiss = useRef(-Infinity);
  const sim = useRef({ ms: 0, level: 0.3, next: 0, held: false, consecutive: 0 });
  const band = useRef<HTMLSpanElement | null>(null);
  const needle = useRef<HTMLSpanElement | null>(null);
  const clock = useRound(
    roundKey(dish, "cook"),
    HEAT.lengthMs,
    (now) => {
      const s = sim.current;
      for (; s.ms <= now && s.ms < HEAT.lengthMs; s.ms += HEAT.stepMs) {
        while (s.next < presses.current.length && presses.current[s.next] <= s.ms) {
          s.held = !s.held;
          s.next += 1;
        }
        s.level = heatStep(s.level, s.held);
        if (service && s.ms >= HEAT.warmUpMs) {
          const inside = Math.abs(s.level - heatTarget(seed, s.ms, dish)) <= HEAT.band / 2;
          s.consecutive = inside ? s.consecutive + HEAT.stepMs : 0;
          setRun(Math.floor(s.consecutive / 100));
        }
      }
      const target = heatTarget(seed, Math.max(0, now), service ? dish : undefined);
      if (s.held && now - lastHiss.current >= 360 - 140 * s.level) {
        kitchenHeatSound(style, s.level);
        lastHiss.current = now;
      }
      if (service) setExpired(targets.filter(at => now > at + TURN_WINDOW).length);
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
        {service && <div className="sa-heat-run">{run ? `${(run / 10).toFixed(1)}s` : move.power}</div>}
        <div className="sa-kitchen-cues">
          {targets.map((target, i) => {
            const hit = turned.some((ms) => Math.abs(ms - target) <= TURN_WINDOW);
            return <b key={target} className={hit ? "is-done" : cue === i ? "is-now" : i < expired ? "is-late" : ""}>{hit ? "✓" : i < expired ? "×" : i + 1}</b>;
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

function FinishRound({ dish, seed, parts, onEnd }: RoundProps & { parts: number[] }) {
  const needle = useRef<HTMLSpanElement>(null);
  const started = useRef(0);
  const ended = useRef(false);
  const target = finishTarget(seed);
  const safe = Math.round(platingScore(seed, parts) * 100);
  const finish = (risk: boolean) => {
    if (ended.current) return;
    ended.current = true;
    const ms = Math.round(performance.now() - started.current);
    const inputs = risk && ms <= FINISH.lengthMs ? [...parts, ms] : parts;
    kitchenPlateSound(3, platingScore(seed, inputs) > safe / 100);
    onEnd(inputs);
  };
  const latest = useRef(finish);
  useEffect(() => { latest.current = finish; });
  useEffect(() => {
    started.current = performance.now();
    let raf = 0;
    const tick = () => {
      const ms = performance.now() - started.current;
      if (ms >= FINISH.lengthMs) return latest.current(false);
      if (needle.current) needle.current.style.left = `${finishPosition(ms) * 100}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const action = { pot: "Swirl", bowl: "Dress", pan: "Sauce", oven: "Glaze" }[cookingStyle(dish)];
  return (
    <div onKeyDownCapture={(event) => {
      // Still holding the key that placed the last part must not gamble the plate.
      if (event.repeat && isPressKey(event.key)) event.preventDefault();
    }}>
      <strong className="sa-finish-call">Green +25 · Gold +60 · Miss −20</strong>
      <div className="sa-cook-heat sa-chef-finish" aria-hidden="true">
        <span className="sa-cook-band" style={{ left: `${(target - FINISH.radius) * 100}%`, width: `${FINISH.radius * 200}%` }} />
        <span className="sa-finish-gold" style={{ left: `${(target - FINISH.center) * 100}%`, width: `${FINISH.center * 200}%` }} />
        <span ref={needle} className="sa-cook-needle" />
      </div>
      <div className="sa-kitchen-keys">
        <button type="button" className="sa-cta sa-cook-key" onClick={() => finish(false)}>Keep {safe}%</button>
        <button type="button" autoFocus className="sa-cta sa-cook-key is-cued"
          onPointerDown={event => { event.preventDefault(); finish(true); }}
          onClick={() => finish(true)}>{action} now</button>
      </div>
    </div>
  );
}

function PlateRound({ seed, onEnd, dish, service, onFinishStart }: RoundProps) {
  const parts = [
    <span key="base" className="sa-empty-plate" />,
    <DishArt key="main" dish={dish} />,
    <Ingredient key="side" dish={dish} index={0} />,
    dishInputs(dish).length === 1
      ? <StackAcresIcon key="garnish" name="flower2" size={32} />
      : <Ingredient key="garnish" dish={dish} index={1} />,
  ];
  const [order] = useState(() => plateOrder(seed));
  const [showing, setShowing] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const picks = useRef<number[]>([]);
  const ended = useRef(false);
  const finish = (presses: number[]) => {
    if (ended.current) return;
    ended.current = true;
    onEnd(presses);
  };
  const clock = useRound(
    roundKey(dish, "plate"),
    PLATE.lengthMs,
    (ms) => {
      const next = ms < 0 ? null : ms >= PLATE.showMs ? -1 : Math.floor(ms / (PLATE.showMs / PLATE.parts));
      setShowing(next);
    },
    // The timeout can fire before React commits the fourth tap.
    () => { if (picks.current.length < PLATE.parts) finish(picks.current); },
  );
  const yours = showing === -1;
  const lit = showing !== null && showing >= 0 ? order[showing] : null;
  useEffect(() => {
    if (lit !== null) kitchenPlateSound(lit, true);
  }, [lit]);
  const pick = (part: number) => {
    if (!yours || ended.current || clock() > PLATE.lengthMs || picks.current.includes(part)) return;
    kitchenPlateSound(part, false);
    const next = [...picks.current, part];
    picks.current = next;
    setPicked(next);
    if (next.length === PLATE.parts) {
      if (service) onFinishStart?.();
      else finish(next);
    }
  };
  if (service && picked.length === PLATE.parts) return <FinishRound dish={dish} seed={seed} parts={picked} onEnd={finish} />;
  return (
    <div className="sa-cook-parts" role="group" aria-label={yours ? "Tap the order back" : "Watch the order"}>
      {PLATE_PARTS.map((label, part) => {
        const place = picked.indexOf(part);
        const clue = yours && place < 0 && order.indexOf(part) < (service?.hints ?? 0);
        return (
          <button key={label} type="button" className={clsx("sa-cook-part", lit === part && "is-lit", clue && "is-clue", place >= 0 && "is-picked")} disabled={!yours || place >= 0} onClick={() => pick(part)}>
            <span className="sa-plate-piece">{parts[part]}</span>
            <strong>{lit === part ? (showing ?? 0) + 1 : place >= 0 ? place + 1 : clue ? order.indexOf(part) + 1 : ""}</strong>
            {label}
          </button>
        );
      })}
    </div>
  );
}

const ROUNDS: Readonly<Record<CookStep, (props: RoundProps) => ReactNode>> = { prep: ChopRound, cook: HeatRound, plate: PlateRound };

export function RestaurantCookGame({
  step,
  dish,
  service,
  seed,
  onNext,
  onDone,
  onClose,
}: {
  step: CookStep;
  dish: DishId;
  service?: RoundProps["service"];
  seed: number | null;
  onNext?: () => void;
  onDone: (presses: number[], seed: number) => Promise<boolean> | void;
  onClose: () => void;
}) {
  const guest = service?.ticket.guest ?? "";
  const focus = guestRequest(guest);
  const express = service ? Math.max(0, Math.ceil((service.ticket.orderedAt + EXPRESS_MS - service.now) / 1000)) : 0;
  const [saved, setSaved] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [why, setWhy] = useState("");
  // The close button isn't given the focus: Space and Enter play the round, and must not put the ticket back.
  const { onBackdropMouseDown } = useModalDismiss(onClose);
  const [score, setScore] = useState<number | null>(null);
  const hasNext = !!onNext;
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (score === null || (hasNext && !empty)) return;
    const timer = window.setTimeout(() => close.current(), RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [score, hasNext, empty]);
  const [round, setRound] = useState(seed);
  if (round === null && seed !== null) setRound(seed);
  const Round = ROUNDS[step];
  const title = step === "prep" ? (cookingStyle(dish) === "oven" ? "Fold" : "Chop") : step === "cook" ? "Cook" : "Plate";
  const how = finishing ? "Keep your score or stop the marker on gold." : instructions(dish, step);

  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className={clsx("sa-store-card sa-cook", service && "sa-cook-service")} role="dialog" aria-modal="true" aria-label={`${title}: ${dishLabel(dish)}`}>
        <header className="sa-store-head">
          <h2>
            {title}: {dishLabel(dish)}
          </h2>
          <button type="button" className="sa-store-close" aria-label="Put it back" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel sa-cook-panel">
          {service && <div className="sa-chef-slip">
            <span>{guestName(guest)}</span>
            <b className={focus === step ? "is-focus" : ""}>★ {STATIONS[focus]} 85%</b>
            <span>{express ? `Express · ${express}s` : "Express ended"}</span>
          </div>}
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
            {empty ? "No moves yet. Try this station again." : score === null ? how : `${verdictWord(score)}: ${Math.round(score * 100)}%`}
          </p>
          {score !== null && hasNext && !empty && <p className="sa-grocery-intro">{why}</p>}
          {score !== null && onNext && !empty && (
            <div className="sa-kitchen-keys">
              <button type="button" className="sa-cta sa-cook-key" disabled={!saved} onClick={onNext}>
                {!saved ? "Saving…" : step === "prep" ? "Go to stove" : step === "cook" ? "Plate the dish" : "Pick up order"}
              </button>
            </div>
          )}
          {score === null && <div className="sa-cook-round">
            {round !== null && (
              <Round
                dish={dish}
                seed={round}
                service={service}
                onFinishStart={() => setFinishing(true)}
                onEnd={(presses) => {
                  markCooked(roundKey(dish, step));
                  const got = cookScore(step, round, presses, dish, !!service);
                  if (got >= 0.65) goldSound();
                  setScore(got);
                  setWhy(roundNote(step, round, presses, dish));
                  setEmpty(Boolean(onNext && !presses.length));
                  void onDone(presses, round)?.then(setSaved);
                }}
              />
            )}
          </div>}
        </div>
      </section>
    </div>
  );
}
