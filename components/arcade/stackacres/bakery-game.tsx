"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { AlarmClock, BookOpen, Check, Flame, Heart, Star, Undo2, Wheat, X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { goldSound, kitchenHeatSound, kitchenPlateSound, kitchenPrepSound, kitchenTurnSound } from "@/lib/audio/stackacres-sfx";
import {
  BAKERY_PANTRY, bakeryAssembly, matchesBakeryRecipe, BAKE_MS, MARK_RADIUS, POUR_MS, SHADES, upgrades, type Recipe,
  bakeryOrder, bakeryResult, pourTime, type BakeryVisit, type Bake, type BakeryOrder, type Flavour, type Mark,
} from "@/lib/stackacres/bakery";
import { bakeryReaction, mixFeedback, mixPrompt, scoopProblem } from "@/lib/stackacres/bakery-dialogue";
import { dishInputs } from "@/lib/stackacres/restaurant-menu";
import { displayName } from "@/lib/stackacres/display-names";
import type { CookStep } from "@/lib/stackacres/restaurant-cooking";
import { kitchenJobToday, nextPaidOrder, type RestaurantState } from "@/lib/stackacres/restaurant";
import { BAKED_DISHES, dishLabel } from "@/lib/stackacres/restaurant-menu";
import { MAX_PAID_ORDERS, ORDER_WAGE, orderWage, type Ticket } from "@/lib/stackacres/restaurant-shift";
import { machineItemIcon, machineItemNoun } from "@/lib/stackacres/machine-items";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import { StaffPortrait } from "./grocery-art";
import { BakeryDough } from "./bakery-dough";
import { GLAZE_PROTOCOL, GLAZES, HANDS_PROTOCOL, MAX_PERSONAL_TOPPINGS, onPastry, type DoughPoint } from "@/lib/stackacres/bakery-hands";
import { IngredientIcon, MixingBowl, Oven, Pastry } from "./bakery-art";
import styles from "./bakery-game.module.css";

const steps = ["prep", "cook", "plate"] as const;
const stations = { prep: "Mix", cook: "Bake", plate: "Decorate" };
/** The clock takes back only the station in hand. The guest may have left too, so nothing here promises they are waiting. */
const timeUp: Record<CookStep, { lost: string; station: string }> = {
  prep: { lost: "this mix was lost.", station: "prep board" },
  cook: { lost: "this bake was lost. The mix is kept.", station: "oven" },
  plate: { lost: "these toppings were lost. The mix and bake are kept.", station: "bakery counter" },
};
const percent = (ratio: number) => Math.round(ratio * 100) + "%";

function Shop({ order, step, scores, seconds, visits, children, onClose }: {
  order: BakeryOrder; step?: CookStep; scores: Ticket["scores"]; seconds?: number | null; visits?: number;
  children: ReactNode; onClose: () => void;
}) {
  const { onBackdropMouseDown } = useModalDismiss(onClose);
  const lines = {
    prep: <><IngredientIcon flavour={order.mixes[order.mix]} />{order.mixes[order.mix]} · {order.pour}%</>,
    cook: <><Flame fill="#ffae45" />{SHADES[order.shade]}</>,
    plate: <><IngredientIcon flavour={order.finishes[order.finish]} />{order.finishes[order.finish]} × {order.marks.length}</>,
  };
  const title = step ? stations[step] : "Order served";
  return <div className={`sa-store-scrim ${styles.scrim}`} onMouseDown={onBackdropMouseDown}>
    <section className={styles.shop} role="dialog" aria-modal="true" aria-label={`${title}: ${dishLabel(order.dish)}`}>
      <header>
        <Wheat aria-hidden /> <strong>{title}</strong>
        {seconds != null && <span data-low={seconds < 8}><AlarmClock size={18}/>{seconds}s</span>}
        <button aria-label="Back to bakery" onClick={onClose}><X/></button>
      </header>
      <aside className={styles.slip}>
        <div className={styles.guest}>
          <StaffPortrait name={order.guest} scale={2}/>
          <div>
            {displayName(order.guest)}
            {visits && visits > 1 ? <span className={styles.visits} aria-label={`Visit ${visits}`}>
              <Heart size={13} fill="currentColor"/>{visits}
            </span> : null}
            <strong>{dishLabel(order.dish)}</strong>
          </div>
        </div>
        <svg className={styles.preview} viewBox="0 0 300 180" aria-hidden>
          <Pastry order={order} bake={{ marks: order.marks }}/>
        </svg>
        {steps.map((station, i) => <div key={station} className={styles.line} aria-current={step === station ? "step" : undefined}>
          <small>{i+1} · {stations[station]} {scores[station] !== undefined && <b><Check size={14}/>{percent(scores[station])}</b>}</small>
          <span>{lines[station]}</span>
        </div>)}
      </aside>
      <div className={styles.bench}>{children}</div>
    </section>
  </div>;
}

function Choices({ options, selected, choose }: { options: readonly Flavour[]; selected?: number; choose: (value: number) => void }) {
  return <div className={styles.choices}>{options.map((flavour, i) =>
    <button key={flavour} aria-pressed={selected === i} onClick={() => { choose(i); kitchenPlateSound(i, true); }}>
      <IngredientIcon flavour={flavour}/>{flavour}
    </button>)}</div>;
}

function Gauge({ ms, total, zones }: { ms: number; total: number; zones: [number, number, string][] }) {
  return <div className={styles.gauge} aria-hidden>
    <div style={{width:percent(ms / total)}}/>
    {zones.map(([target, spread, label]) => <span key={target} style={{
      left: (target - spread) / total * 100 + "%", width: spread * 2 / total * 100 + "%",
    }}><b>{label}</b></span>)}
    <i style={{left: ms / total * 100 + "%"}}/>
  </div>;
}

// Read the input time directly, independent of the animation frame rate.
function useTimer(limit: number, onLimit: () => void) {
  const start = useRef<number | null>(null);
  const [running, setRunning] = useState(false);
  const [ms, setMs] = useState(0);
  const finish = useEffectEvent(onLimit);
  useEffect(() => {
    if (!running) return;
    let frame: number;
    const tick = () => {
      if (start.current === null) return;
      const elapsed = Math.round(performance.now() - start.current);
      if (elapsed >= limit) { finish(); return; }
      setMs(elapsed);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, limit]);
  return {
    ms, running,
    begin() {
      if (start.current !== null) return;
      start.current = performance.now();
      setRunning(true);
    },
    cancel() { start.current = null; setRunning(false); setMs(0); },
    elapsed() {
      return start.current === null ? 0 : Math.max(1, Math.min(limit, Math.round(performance.now() - start.current)));
    },
  };
}

type StationProps = { known: boolean; previous?: BakeryVisit; order: BakeryOrder; bake: Bake; done: (inputs: number[], feedback: string) => void };

const SLIP_MS = 200;

function Mix({ order, known, previous, done }: StationProps) {
  const [scoops, setScoops] = useState<number[]>([]);
  const [assembled, setAssembled] = useState(false);
  const [mix, choose] = useState<number>();
  const [poured, setPoured] = useState<number>();
  const [slipped, setSlipped] = useState(false);
  const timer = useTimer(POUR_MS, release);
  function release() {
    const ms = timer.elapsed();
    if (!ms || mix === undefined) return;
    // A tap is a slip, not a pour: it always scored nothing, with no way to take it back.
    if (ms < SLIP_MS) {
      timer.cancel();
      setSlipped(true);
      return;
    }
    const delta = ms - pourTime(order);
    const exact = Math.abs(delta) <= order.pourWindow;
    kitchenPrepSound(true, exact);
    setPoured(ms);
    timer.cancel();
  }
  if (poured !== undefined && mix !== undefined) return <BakeryDough dish={order.dish} onDone={(dough: DoughPoint[]) => {
    done([mix, poured, HANDS_PROTOCOL, scoops.length, ...scoops, ...dough.flatMap(p => [p.x, p.y])],
      mixFeedback(order, mix, poured, dough));
  }}/>;
  const problem = scoopProblem(order.dish, scoops);
  if (!assembled) return <>
    <p>{known ? "You know this one. Add it all, or scoop it yourself." : "Build the recipe, one scoop at a time."}</p>
    <div className={styles.recipeCard}>
      <strong>{dishLabel(order.dish)} · recipe card</strong>
      {dishInputs(order.dish).map(({ item, quantity }) => <span key={item}>
        {machineItemNoun(item, 1)} × {quantity}
        <b>{scoops.filter(i => BAKERY_PANTRY[i] === item).length}/{quantity}</b>
      </span>)}
    </div>
    <div className={styles.pantry} role="group" aria-label="Recipe ingredients">
      {BAKERY_PANTRY.map((item, i) => <button key={item}
        disabled={scoops.length >= bakeryAssembly(order.dish).length + 2}
        onClick={() => { setScoops([...scoops, i]); kitchenPlateSound(scoops.length % 4, true); }}>
        <StackAcresIcon name={machineItemIcon(item) as PainterName} size={28}/>{machineItemNoun(item, 1)}<b>+1</b>
      </button>)}
    </div>
    <p role="status">{problem ?? (matchesBakeryRecipe(order.dish, scoops) ? "Recipe matched! Ready for your flavour." :
      scoops.length ? `${scoops.map(i => machineItemNoun(BAKERY_PANTRY[i], 1)).join(" · ")}` : "Add the ingredients shown on the card.")}</p>
    <div className={styles.actions}>
      <button disabled={!scoops.length} aria-label="Undo ingredient" onClick={() => setScoops(scoops.slice(0, -1))}><Undo2/></button>
      {known && !scoops.length
        ? <button className={styles.action} onClick={() => { setScoops(bakeryAssembly(order.dish)); kitchenPlateSound(0, true); }}>Add it all</button>
        : <button className={styles.action} disabled={!matchesBakeryRecipe(order.dish, scoops)} onClick={() => setAssembled(true)}>Mix this batch</button>}
    </div>
  </>;
  return <>
    <p>{mix === undefined ? mixPrompt(order, previous) : slipped && !timer.running ? "Keep holding, then release in the green zone." : "Release in the green zone."}</p>
    <div className={styles.art}><MixingBowl flavour={mix === undefined ? undefined : order.mixes[mix]} ms={timer.ms} pouring={timer.running}/></div>
    <Gauge ms={timer.ms} total={POUR_MS} zones={[[pourTime(order), order.pourWindow, order.pour + "%"]]}/>
    <Choices options={order.mixes} selected={mix} choose={i => { if (!timer.running) choose(i); }}/>
    <button className={styles.action} disabled={mix === undefined}
      onPointerDown={e => {
        if (mix === undefined || !e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        timer.begin();
      }}
      onPointerUp={e => { if (e.isPrimary) release(); }}
      onPointerCancel={timer.cancel}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => {
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) timer.begin(); }
      }}
      onKeyUp={e => { if (e.key === " " || e.key === "Enter") release(); }}>
      {timer.running ? `Pouring · ${percent(timer.ms / POUR_MS)}` : "Hold to pour"}
    </button>
  </>;
}

const DOUBLE_TAP_MS = 300;

function BakeTray({ order, bake, done }: StationProps) {
  const [turn, setTurn] = useState(0);
  const tapped = useRef(-Infinity);
  const timer = useTimer(BAKE_MS, takeOut);
  const turnedWell = Math.abs(turn - order.turn) <= order.turnWindow;
  function takeOut() {
    const ms = timer.elapsed();
    const exact = Math.abs(ms - order.pull) <= order.pullWindow;
    kitchenTurnSound("oven", exact);
    done([turn, ms], !exact ? (ms < order.pull ? "A little pale. Bake longer next time." : "Too dark. Pull the tray sooner.") :
      turnedWell ? "Evenly baked, edge to edge!" : "Nice colour! Aim for the first stripe on the turn.");
  }
  function tap() {
    // One button does all three jobs, so a double tap must not turn the tray it only just put in.
    if (performance.now() - tapped.current < DOUBLE_TAP_MS) return;
    tapped.current = performance.now();
    if (!timer.running) {
      kitchenHeatSound("oven", 0.7);
      timer.begin();
    } else if (!turn) {
      const ms = timer.elapsed();
      kitchenTurnSound("oven", Math.abs(ms - order.turn) <= order.turnWindow);
      setTurn(ms);
    } else takeOut();
  }
  return <>
    <p>{!turn ? "Turn on the first stripe. Take out on the second." :
      `${turnedWell ? "Nice turn!" : turn < order.turn ? "Early turn." : "Late turn."} Take out on the second stripe.`}</p>
    <div className={styles.art}><Oven order={order} bake={bake} ms={timer.ms} turned={!!turn}/></div>
    <Gauge ms={timer.ms} total={BAKE_MS} zones={[[order.turn, order.turnWindow, "Turn"], [order.pull, order.pullWindow, "Out"]]}/>
    <button className={styles.action} onClick={tap} onKeyDown={e => { if (e.repeat) e.preventDefault(); }}>{!timer.running ? "Start oven" : !turn ? "Turn tray" : "Take out"}</button>
  </>;
}

function Decorate({ order, bake, done }: StationProps) {
  const [finish, choose] = useState<number>();
  const [marks, setMarks] = useState<Mark[]>([]);
  const [extras, setExtras] = useState<NonNullable<Bake["extras"]>>([]);
  const [personal, setPersonal] = useState(false);
  const [orderedFinish, setOrderedFinish] = useState<number>();
  const [glaze, setGlaze] = useState<number>(GLAZES.length);
  const [cursor, setCursor] = useState(order.dish === "biscuits" ? order.marks[0] : { x: 150, y: 82 });
  const full = marks.length === order.marks.length;
  function stamp({ x, y }: Mark) {
    if (finish === undefined || x < 0 || x > 300 || y < 0 || y > 180) return;
    if (full) {
      if (personal && extras.length < MAX_PERSONAL_TOPPINGS && onPastry({ x, y }, order.dish)) {
        setExtras([...extras, { x: Math.round(x), y: Math.round(y), finish }]);
        kitchenPlateSound(extras.length % 4, true);
      }
      return;
    }
    kitchenPlateSound(marks.length % 4, false);
    setMarks([...marks, { x: Math.round(x), y: Math.round(y) }]);
  }
  return <>
    <p>{finish === undefined ? "Choose the topping on the slip." : full ? personal ? "Add your own finishing touches. The customer's decorations are already complete." : "Order complete. Box it, or add your own finishing touches." : "Tap the centre of each ring."}</p>
    <div className={`${styles.art} ${styles.finishingArt}`}>
      {personal && <label className={styles.glazePicker}>Glaze
        <select aria-label="Glaze colour" value={glaze} onChange={event => setGlaze(Number(event.target.value))}>
          <option value={GLAZES.length}>Natural</option>
          {GLAZES.map(({name},i) => <option key={name} value={i}>{name}</option>)}
        </select>
      </label>}
      <svg viewBox="0 0 300 180" className={styles.decorate} aria-label={personal ? "Personal decorating canvas. Arrow keys move, Enter places a topping. Home switches biscuits." : "Topping guides"}
        tabIndex={personal ? 0 : undefined} role="group"
        onKeyDown={event => {
          if (!personal) return;
          const movement: Record<string, [number, number]> = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };
          if (movement[event.key]) {
            event.preventDefault();
            const [dx, dy] = movement[event.key];
            const next = { x: cursor.x + dx, y: cursor.y + dy };
            if (onPastry(next, order.dish)) setCursor(next);
          } else if (event.key === "Home" && order.dish === "biscuits") {
            event.preventDefault();
            const current = order.marks.findIndex(point => Math.hypot(point.x - cursor.x, point.y - cursor.y) < 45);
            setCursor(order.marks[(current + 1) % order.marks.length]);
          } else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); stamp(cursor); }
        }}
        onClick={e => {
          const matrix = e.currentTarget.getScreenCTM();
          if (matrix) stamp(new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse()));
        }}>
        <Pastry order={order} bake={{...bake, marks, finish: personal ? orderedFinish : finish, extras, glaze: glaze < GLAZES.length ? glaze : undefined}}/>
        {personal && <circle cx={cursor.x} cy={cursor.y} r="9" fill="none" stroke="#23725c" strokeWidth="2" strokeDasharray="3 2"/>}
        {order.marks.map(({x,y},i) => full || marks.some(m => Math.hypot(x-m.x,y-m.y) <= MARK_RADIUS) ? null :
          <circle key={i} cx={x} cy={y} r={MARK_RADIUS} role="button" aria-label={`Spot ${i+1}`}
            aria-disabled={finish === undefined} tabIndex={finish === undefined ? -1 : 0}
            onKeyDown={e => {
              if (e.key === " " || e.key === "Enter") { e.preventDefault(); stamp({x,y}); }
            }}
            fill="#fff9dcbb" stroke="#23574f" strokeWidth="3" strokeDasharray="5 3"/>
        )}
      </svg>
    </div>
    <Choices options={order.finishes} selected={finish} choose={choose}/>
    <div className={styles.actions}>
    {full && <button className={styles.personalButton} aria-pressed={personal} onClick={() => {
      if (!personal) setOrderedFinish(finish);
      else if (orderedFinish !== undefined) choose(orderedFinish);
      setPersonal(!personal);
    }}>{personal ? `Personal touches · ${extras.length}/${MAX_PERSONAL_TOPPINGS}` : "Add a personal touch"}</button>}
      <button aria-label="Undo topping" disabled={!marks.length} onClick={() => {
        if (extras.length) setExtras(extras.slice(0, -1));
        else { setMarks(marks.slice(0, -1)); setPersonal(false); }
      }}><Undo2/></button>
      <button className={styles.action} disabled={!full} onClick={() => {
        if (finish === undefined) return;
        const customerFinish = personal ? orderedFinish ?? finish : finish;
        done([customerFinish, ...marks.flatMap(m => [m.x, m.y]), ...(extras.length || glaze < GLAZES.length ? [GLAZE_PROTOCOL, glaze, ...extras.flatMap(m => [m.finish, m.x, m.y])] : [])], customerFinish !== order.finish ? `They wanted ${order.finishes[order.finish]}.` :
          order.marks.every(t => marks.some(m => Math.hypot(t.x-m.x,t.y-m.y) <= MARK_RADIUS)) ? "Every topping in its place!" : "Aim for the middle of the rings.");
      }}>Box it · {marks.length}/{order.marks.length}</button>
    </div>
  </>;
}

export function BakeryGame({ ticket, recipes, previous, seed, step, seconds, onDone, onNext, onClose }: {
  ticket: Ticket; recipes: Recipe[]; previous?: BakeryVisit; seed: number; step: CookStep; seconds: number | null;
  onDone: (inputs: number[]) => Promise<boolean>; onNext?: () => void; onClose: () => void;
}) {
  const order = bakeryOrder(seed, ticket, recipes.length);
  const submitted = useRef(false);
  const [result, setResult] = useState<{ bake: Bake; score: number; feedback: string; saved: boolean }>();
  const [claimed, setClaimed] = useState(false);
  if (seconds !== null && !claimed) setClaimed(true);
  function done(inputs: number[], feedback: string) {
    if (submitted.current || !seconds) return;
    const preview = bakeryResult(order, step, inputs, BAKE_MS);
    if (!preview) return;
    submitted.current = true;
    const grade = { score: preview.score, bake: { ...ticket.bake, ...preview.bake }, feedback };
    if (step === "plate" && ticket.bake?.mix !== undefined && ticket.bake.pull !== undefined &&
        !recipes.some(r => r.dish === ticket.dish && r.mix === ticket.bake?.mix)) {
      const unlock = upgrades.find(u => u.at === recipes.length + 1);
      const discovery = unlock ? `${unlock.name} unlocked!` : `Learned ${order.mixes[ticket.bake.mix]} ${dishLabel(ticket.dish)}!`;
      grade.feedback = grade.score === 1 ? discovery : `${feedback} ${discovery}`;
    }
    setResult({ ...grade, saved: false });
    void onDone(inputs).then(ok => {
      if (ok) {
        if (grade.score === 1) goldSound();
        setResult({ ...grade, saved: true });
      }
    });
  }
  const Station = { prep: Mix, cook: BakeTray, plate: Decorate }[step];
  return <Shop order={order} visits={previous && previous.visits + 1} step={step} scores={result ? {...ticket.scores, [step]:result.score} : ticket.scores}
    seconds={result ? null : seconds} onClose={onClose}>
    {result ? <>
      <strong className={styles.grade}><Star fill="#ffbe46"/>{percent(result.score)}</strong>
      <div className={styles.art}>
        {step === "prep" ? <MixingBowl flavour={order.mixes[result.bake.mix!]} ms={result.bake.pour!} pouring={false}/> :
          <svg viewBox="0 0 300 180" aria-hidden><Pastry order={order} bake={result.bake}/></svg>}
      </div>
      <p role="status">{result.saved ? result.feedback : "Checking your work…"}</p>
      <button className={styles.action} disabled={!result.saved} onClick={onNext ?? onClose}>
        {!result.saved ? "Finishing…" : !onNext ? "Back to shop" :
          step === "prep" ? "Go to oven" : step === "cook" ? "Decorate" : `Take to ${displayName(order.guest)}`}
      </button>
    </> : seconds ? <Station order={order} known={recipes.some(r => r.dish === ticket.dish)} previous={previous} bake={ticket.bake ?? {}} done={done}/> :
      claimed ? <><p role="alert">Time’s up, so {timeUp[step].lost} If {displayName(order.guest)} is still waiting, start again at the {timeUp[step].station}.</p><button className={styles.action} onClick={onClose}>Back to shop</button></> :
      <p>Getting the order…</p>}
  </Shop>;
}

function RecipeProgress({ count }: { count: number }) {
  const goal = upgrades.find(upgrade => upgrade.at > count);
  const total = BAKED_DISHES.length * 3;
  const target = goal?.at ?? total;
  return <div className={styles.progress}>
    <BookOpen size={17} aria-hidden/>
    <span>{count}/{target} recipes</span>
    <div aria-hidden><i style={{ width: percent(count / target) }}/></div>
    <span>{goal?.effect ?? (count === total ? "Book complete!" : "Full recipe book")}</span>
  </div>;
}

type ReceiptAction = "restaurant-collect" | "restaurant-work";

export function BakeryReceipt({ state, now, ticket, onAction, onClose }: {
  state: RestaurantState; now: number; ticket: Ticket;
  onAction: (action: ReceiptAction) => Promise<void>; onClose: () => void;
}) {
  const [busy, setBusy] = useState<ReceiptAction>();
  const { shift, seed, till } = state;
  const { employee, recipes = [], regulars = [] } = shift;
  const order = bakeryOrder(seed, ticket, recipes.length);
  const visits = regulars.find(r => r.guest === ticket.guest)?.visits;
  const tip = orderWage(ticket) - ORDER_WAGE;
  const hired = kitchenJobToday(shift, now) === "hired";
  const offer = hired && nextPaidOrder(state, now);
  const next = offer && bakeryOrder(seed, offer);
  const seated = shift.tickets.find(t => t.step === "eat");
  const waiting = seated?.until ? Math.max(0, Math.ceil((seated.until - now) / 1000)) : 0;
  const choose = async (action: ReceiptAction) => {
    if (busy) return;
    setBusy(action);
    await onAction(action);
    setBusy(undefined);
  };

  return <Shop order={order} visits={visits} scores={ticket.scores} onClose={onClose}>
    <p>{displayName(ticket.guest)} · “{bakeryReaction(order, ticket)}”</p>
    <div className={styles.receipt}>
      <div className={styles.delivered}>
        <svg viewBox="0 0 300 180" aria-hidden><Pastry order={order} bake={ticket.bake ?? {}}/></svg>
        {employee && <strong className={styles.grade}>{ORDER_WAGE} Gold + {tip} tip</strong>}
      </div>
      {employee && <div className={styles.offer}>
        {next && offer ? <>
          <strong>Next · {displayName(next.guest)}</strong>
          <svg className={styles.sample} viewBox="0 0 300 180" aria-hidden><Pastry order={next} bake={{ marks: next.marks }}/></svg>
          <span>{next.mixes[next.mix]} {dishLabel(next.dish)}</span>
        </> : <>
          <Check aria-hidden/>
          <strong>Shift complete</strong>
          <span>{hired ? "More orders next farm day" : "Talk to Marlowe for more work"}</span>
        </>}
      </div>}
    </div>
    <RecipeProgress count={recipes.length}/>
    {employee ? <div className={styles.receiptActions}>
      <button disabled={!!busy || !till.takings} onClick={() => void choose("restaurant-collect")}>
        {busy === "restaurant-collect" ? "Collecting…" : till.takings ? `Collect ${till.takings} Gold` : "Wages collected"}
      </button>
      {offer ? <button className={styles.action} disabled={!!busy || !!waiting} onClick={() => void choose("restaurant-work")}>
        {busy === "restaurant-work" ? "Taking order…" : waiting ? `Next in ${waiting}s` : `Take order ${offer.index + 1}/${MAX_PAID_ORDERS}`}
      </button> : <button onClick={onClose}>Back to shop</button>}
    </div> : <button className={styles.action} onClick={onClose}>Back to shop</button>}
  </Shop>;
}
