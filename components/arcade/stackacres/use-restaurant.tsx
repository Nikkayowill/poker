"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { panelSound } from "@/lib/audio/stackacres-sfx";
import type { Action } from "@/lib/stackacres/farm-actions";
import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import type { Cell } from "@/lib/stackacres/grocery-layout";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { inService, kitchenJobToday, nextPaidOrder, restaurantStatus, restaurantTillPay, settleRestaurant, type RestaurantState, type RestaurantStatus, type RestaurantView } from "@/lib/stackacres/restaurant";
import { COOK_MIN_MS, type CookStep } from "@/lib/stackacres/restaurant-cooking";
import { restaurantPlan } from "@/lib/stackacres/restaurant-layout";
import { awayForecast, fridgeWarning, whyGuestsLeft } from "@/lib/stackacres/restaurant-guests";
import { RESTAURANT_MANAGER, managerCanWork, managerFixLabel, managerGreeting, managerShiftOffer } from "@/lib/stackacres/restaurant-manager";
import { dishLabel, platePicture, type Venue } from "@/lib/stackacres/restaurant-menu";
import { roundNote } from "@/lib/stackacres/cooking-feedback";
import { EMPLOYEE_PATIENCE, MAX_PAID_ORDERS, ORDER_WAGE, QUALITY_TIP, SERVICE, YOU, carriedPlate, cookSeed, plateToPickUp, shiftAt, ticketFor, ticketStatus, type Ticket, type TicketStatus } from "@/lib/stackacres/restaurant-shift";
import { RestaurantPicture } from "./grocery-art";
import { useRestaurantArrange } from "./restaurant-arrange";
import { BakeryGame, BakeryReceipt } from "./bakery-game";
import { guestName, guestRequest, platingHints, STATIONS } from "@/lib/stackacres/restaurant-chef";
import { RestaurantReview } from "./restaurant-review";
import { RestaurantCookGame } from "./restaurant-cook-game";
import { RestaurantDesk, type RestaurantDeskProps, type RestaurantTab } from "./restaurant-desk";
import { RestaurantManagerDialogue } from "./restaurant-manager-dialogue";
import { RestaurantSaleSheet } from "./restaurant-sale-sheet";
import type { FarmActionResult } from "./farm-action-result";
import type { RestaurantGhost, RestaurantTap } from "./world-contract";

const TICK_MS = 500;
const ATTEND_EVERY_MS = 15_000;
const ATTEND_AHEAD_MS = 20_000;
const HAND_IN_MARGIN_MS = 150;
const NOTICE_MS = 3_500;
const SHOWN_TICKETS = 4;

const STATUS_WORDS: Readonly<Record<TicketStatus, string>> = {
  created: "To chop",
  prepping: "Prepping",
  cooking: "Cooking",
  plated: "Ready",
  served: "Eating",
  cleared: "Clearing",
};
const NOTHING_TO: Readonly<Record<CookStep, string>> = {
  prep: "Nothing to chop right now.",
  cook: "Nothing to cook right now.",
  plate: "Nothing to plate right now.",
};

const BAKERY_EMPTY: Record<CookStep, string> = {
  prep: "Nothing to mix yet.",
  cook: "No trays for the oven.",
  plate: "No bakes to finish.",
};
const BAKERY_LABELS: Record<Ticket["step"], string> = {
  prep: "Mix", cook: "Bake", plate: "Decorate", serve: "Boxed", eat: "Served", clear: "Clear",
};

function ticketLabel(ticket: Ticket, bakery: boolean) {
  if (bakery) return BAKERY_LABELS[ticket.step];
  if (ticket.by === null && ticket.step === "cook") return "To cook";
  if (ticket.by === null && ticket.step === "plate") return "To plate";
  return STATUS_WORDS[ticketStatus(ticket)];
}

interface Cooking {
  ticket: string;
  step: CookStep;
  order: Ticket;
  recipes: NonNullable<RestaurantState["shift"]["recipes"]>;
  /** Set once the round is handed in or walked away from, so neither happens twice. */
  over: boolean;
  taken: Promise<FarmActionResult>;
  takenAt: number;
}

interface RestaurantShell {
  scene: RestaurantState | null;
  ghost: RestaurantGhost | null;
  buildMode: boolean;
  onBuildTap: (tile: Cell) => void;
  cancel: () => void;
  onTap: (what: RestaurantTap) => void;
  onStaffTap: (name: string) => void;
  ui: ReactNode;
}

const MANAGER_LINES = { greeting: managerGreeting, offer: managerShiftOffer };
const MANAGER_VISITS_KEY = "sa-marlowe-visits";

/** How many times Marlowe has greeted the farmer on this device before now. Counts this one for next time. */
function greetedByManager(): number {
  try {
    const before = Number(window.localStorage.getItem(MANAGER_VISITS_KEY)) || 0;
    window.localStorage.setItem(MANAGER_VISITS_KEY, String(before + 1));
    return before;
  } catch {
    return 0;
  }
}

const farmDay = (farmNow: number) => Math.floor(farmNow / STACKACRES_DAY_MS);

export function useRestaurant({
  view,
  businesses,
  venue,
  here,
  gold,
  unlimitedGold,
  inventory,
  flour,
  act: send,
  farmNow,
  farmerTile,
}: {
  view: RestaurantView | null;
  businesses: RestaurantDeskProps["businesses"];
  venue: Venue;
  here: boolean;
  gold: number;
  unlimitedGold: boolean;
  inventory: StackAcresInventory;
  flour: RestaurantDeskProps["flour"];
  act: (action: Action) => Promise<FarmActionResult>;
  farmNow: () => number;
  farmerTile: () => Cell | null;
}): RestaurantShell {
  const act = useCallback((action: Action) => {
    const scoped = { ...action, venue };
    return send(scoped);
  }, [send, venue]);
  const state = view?.state ?? null;
  const [now, setNow] = useState(farmNow);
  const [selling, setSelling] = useState(false);
  const [desk, setDesk] = useState<{ tab: RestaurantTab; focus: string | null } | null>(null);
  const [cooking, setCooking] = useState<Cooking | null>(null);
  const [receipt, setReceipt] = useState<Ticket | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [managerTalk, setManagerTalk] = useState<keyof typeof MANAGER_LINES | null>(null);
  const [checkedIn, setCheckedIn] = useState(false);
  const [managerVisits, setManagerVisits] = useState(0);
  const [busy, setBusy] = useState(false);
  const owner = Boolean(view?.owned);
  const active = here && view !== null;
  if (!here && desk) setDesk(null);
  if (!here && receipt) setReceipt(null);
  if (!here && managerTalk) setManagerTalk(null);
  if (!here && selling) setSelling(false);
  if (!here && checkedIn) setCheckedIn(false);
  if (!here && notice) setNotice(null);

  const stateRef = useRef(state);
  const cookingRef = useRef(cooking);
  useLayoutEffect(() => {
    stateRef.current = state;
    cookingRef.current = cooking;
  });

  const live = useMemo(() => (state ? settleRestaurant(state, now) : null), [state, now]);
  const managerContext = useMemo(() => ({
    status: live ? restaurantStatus(live, now) : { title: "Closed", fix: "The manager is still setting up." },
    staffCount: live?.staff.length ?? 0,
    hasOpenOrders: Boolean(live?.shift.tickets.length || live?.shift.waiting.length),
    employeeShift: Boolean(live?.shift.employee),
    business: live && !live.shift.employee
      ? { served: live.shift.served, lost: live.shift.lost, pay: restaurantTillPay(live.till), why: whyGuestsLeft(live.shift),
          warning: managerTalk === "greeting" ? fridgeWarning(awayForecast(live, now)) : null }
      : undefined,
    owner,
    visits: managerVisits,
    tillPay: live ? restaurantTillPay(live.till) : 0,
    ownsMarket: Boolean(businesses.grocery?.owned),
  }), [now, live, managerTalk, owner, managerVisits, businesses.grocery?.owned]);
  // A saved public room can be a previous visit, an offer or an unfinished paid order.
  const paidOrder = !owner && live?.shift.tickets.some(t => t.step !== "eat" && t.step !== "clear");
  const managerApproved = owner ? checkedIn : Boolean(paidOrder);
  const employee = live?.shift.employee;
  const hired = live && kitchenJobToday(live.shift, now) === "hired";
  const done = live && !nextPaidOrder(live, now);
  const waiting = venue === "bakery" && live?.shift.tickets.some(t => t.step === "eat");
  const visitorLine = paidOrder ? "Your order is still on the go. You can pick up where you left off."
    : waiting ? "Let me finish up with this guest first."
    : done ? "That’s all the orders for today. Come back tomorrow."
    : managerTalk === "offer"
      ? `I need a hand with up to ${MAX_PAID_ORDERS} orders today. We supply the ingredients. Each delivery pays ${ORDER_WAGE} Gold, plus up to ${QUALITY_TIP} for quality. You have ${EMPLOYEE_PATIENCE / 60_000} minutes per order.`
      : hired ? "Ready for the next order?" : `Welcome to the ${venue}. I’m Marlowe, the manager. What can I do for you?`;
  const managerLine = managerTalk && (owner ? MANAGER_LINES[managerTalk](managerContext) : visitorLine);
  const workLabel = owner ? "I’ll cover the kitchen"
    : paidOrder || waiting || done ? null
    : hired ? "Take the next order" : managerTalk === "offer" ? "Accept the job" : "Are you hiring?";

  const reply = async (choice: "work" | "desk") => {
    if (busy) return;
    if (owner) {
      if (choice === "desk") {
        setManagerTalk(null);
        setDesk({ tab: "till", focus: null });
      } else {
        if (managerCanWork(managerContext) || !managerContext.status.fix) setCheckedIn(true);
        setManagerTalk("offer");
      }
      return;
    }
    const working = choice === "work" && (managerTalk === "offer" || hired);
    setBusy(true);
    const result = await act(working
      ? { action: "restaurant-work", acceptOffer: !hired }
      : { action: "restaurant-talk", topic: choice === "desk" ? "shop" : "job" });
    setBusy(false);
    if (!result.ok) {
      setManagerTalk(null);
      setNotice(result.message);
    } else if (choice === "desk") {
      setManagerTalk(null);
      setSelling(true);
    } else {
      setManagerTalk(working ? null : "offer");
    }
  };

  const attendedAt = useRef(Number.NEGATIVE_INFINITY);
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const at = farmNow();
      setNow(at);
      const shift = stateRef.current?.shift;
      if (!owner || !managerApproved || !shift || shift.employee || document.hidden || Math.abs(at - attendedAt.current) < ATTEND_EVERY_MS) return;
      if (!shiftAt(at, shift.venue) && !shiftAt(at + ATTEND_AHEAD_MS, shift.venue) && shift.tickets.length + shift.waiting.length === 0) return;
      attendedAt.current = at;
      void act({ action: "restaurant-attend" });
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [active, act, farmNow, managerApproved, owner]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // A paid order the clock has taken. It stays named until the next one or the next day, so it does not just vanish.
  const expired = employee && live
    ? state?.shift.tickets.find((ticket) => ticket.step !== "eat" && farmDay(ticket.orderedAt) === farmDay(now) && !live.shift.tickets.some((left) => left.id === ticket.id)) ?? null
    : null;
  const serving = live !== null && inService(live, now);
  const arrange = useRestaurantArrange({ active: active && !!view?.owned, serving, state, gold, unlimitedGold, act, farmerTile });

  const handingIn = useRef<Promise<unknown>>(Promise.resolve());
  const walkAway = useCallback(
    (from: Cooking) => {
      if (from.over) return;
      from.over = true;
      const saved = stateRef.current;
      const mine = saved?.shift.tickets.find(t => t.id === from.ticket && t.step === from.step && t.by === YOU);
      // The station's clock already put it back. Asking again only earns a refusal.
      if (mine?.until && mine.until <= farmNow()) return;
      const round = saved && mine ? cookSeed(saved.seed, mine) : undefined;
      // A quick return to the station must wait for the earlier claim to clear.
      handingIn.current = from.taken.then(taken => taken.ok
        ? act({ action: "restaurant-drop", ticket: from.ticket, round })
        : null);
    },
    [act, farmNow],
  );
  const closeCooking = useCallback(() => {
    if (cookingRef.current) walkAway(cookingRef.current);
    setCooking(null);
  }, [walkAway]);
  useEffect(() => {
    if (here) return;
    const left = cookingRef.current;
    if (!left) return;
    walkAway(left);
    const timer = window.setTimeout(() => setCooking(null), 0);
    return () => window.clearTimeout(timer);
  }, [here, walkAway]);

  const startCooking = useCallback(
    (step: CookStep, continuing?: string) => {
      const saved = stateRef.current;
      if (!saved || (cookingRef.current && !(continuing && cookingRef.current.over))) return;
      if (!managerApproved) {
        setNotice("Talk to Marlowe at the desk first.");
        return;
      }
      // Getting to work ends the chat, which otherwise covers half the room and the wages button.
      setManagerTalk(null);
      const at = farmNow();
      const { shift } = settleRestaurant(saved, at);
      const ticket = ticketFor(shift.tickets, step, restaurantPlan(saved.layout, saved.shift.venue), pinned);
      if (!ticket || (continuing && continuing !== ticket.id)) {
        if (continuing) setCooking(null);
        setNotice(saved.shift.venue === "bakery" ? BAKERY_EMPTY[step] : NOTHING_TO[step]);
        return;
      }
      const round: Cooking = {
        ticket: ticket.id, step, order: ticket, recipes: shift.recipes ?? [], over: false, takenAt: 0,
        taken: handingIn.current.then(() => act({ action: "restaurant-cook", ticket: ticket.id, step })),
      };
      setCooking(round);
      void round.taken.then((taken) => {
        round.takenAt = performance.now();
        if (taken.ok || round.over) return;
        round.over = true;
        setCooking((was) => (was === round ? null : was));
        setNotice(taken.message);
      });
    },
    [act, farmNow, managerApproved, pinned],
  );
  const handIn = (round: Cooking, presses: number[], seed?: number) => {
    round.over = true;
    const wait = Math.max(0, COOK_MIN_MS[round.step] + HAND_IN_MARGIN_MS - (performance.now() - round.takenAt));
    const saving = new Promise((resolve) => window.setTimeout(resolve, wait))
      .then(() => act({ action: "restaurant-dish-up", ticket: round.ticket, presses, round: seed }))
      .then((result) => {
        if (!result.ok) {
          setNotice(result.message);
          setCooking(was => was === round ? null : was);
        } else if (!presses.length && state?.shift.employee) setNotice("Play the round to earn wages. Try the station again.");
        // An owner's round closes by itself, so what it scored is said in the room.
        else if (seed !== undefined && !state?.shift.employee) setNotice(roundNote(round.step, seed, presses, round.order.dish));
        return result.ok;
      });
    handingIn.current = saving;
    return saving;
  };

  const onTap = useCallback(
    (what: RestaurantTap) => {
      if (!owner && !paidOrder) {
        setNotice("Talk to Marlowe at the desk.");
        return;
      }
      if (typeof what === "object" || what === "plate") {
        if (!managerApproved) {
          setNotice("Talk to Marlowe at the desk first.");
          return;
        }
        setManagerTalk(null);
        const saved = stateRef.current;
        if (!saved || cookingRef.current) return;
        void handingIn.current.then(async () => {
          const current = stateRef.current;
          if (!current) return;
          const { tickets } = settleRestaurant(current, farmNow()).shift;
          const carried = carriedPlate(tickets);
          if (typeof what === "object") {
            if (!carried) return;
            const result = await act({ action: "restaurant-serve", ticket: carried.id, seat: what.seat });
            if (result.ok && (current.shift.venue === "bakery" || current.shift.employee)) {
              setReceipt(carried);
              setNotice(null);
            } else setNotice(result.ok ? "Order served." : result.message);
          } else if (carried) {
            setNotice("Take this plate to the marked guest.");
          } else {
            const ready = plateToPickUp(tickets);
            if (!ready) {
              const plan = restaurantPlan(current.layout, current.shift.venue);
              const prepAtCounter = current.shift.venue === "bakery" && !plan.prep.length && !ticketFor(tickets, "plate", plan);
              startCooking(prepAtCounter ? "prep" : "plate");
              return;
            }
            const result = await act({ action: "restaurant-pick-up", ticket: ready.id });
            setNotice(result.ok ? null : result.message);
          }
        });
        return;
      }
      if (what === "prep" || what === "cook") {
        startCooking(what);
        return;
      }
      panelSound();
      if (!owner) setNotice("Talk to Marlowe at the desk.");
      else setDesk({ tab: what === "fridge" ? "fridge" : "till", focus: null });
    },
    [act, farmNow, owner, paidOrder, managerApproved, startCooking],
  );
  const onStaffTap = useCallback((name: string) => {
    if (!active || busy) return;
    if (name === RESTAURANT_MANAGER) {
      setNotice(null);
      setManagerVisits(greetedByManager());
      setManagerTalk("greeting");
    } else if (owner) setDesk({ tab: "staff", focus: name });
  }, [active, busy, owner]);

  const { layout } = arrange;
  const scene = useMemo(() => (state && layout && layout !== state.layout ? { ...state, layout: [...layout] } : state), [state, layout]);

  const mine = cooking && state?.shift.tickets.find((ticket) => ticket.id === cooking.ticket && ticket.by === YOU && ticket.step === cooking.step);
  const { controls, open: openTray } = arrange;
  const closeDesk = useCallback(() => {
    panelSound();
    setDesk(null);
  }, []);
  const closeSale = useCallback(() => {
    panelSound();
    setSelling(false);
  }, []);

  const nextStation = cooking && state?.shift.employee ? () => {
    if (cooking.step !== "plate") {
      startCooking(cooking.step === "prep" ? "cook" : "plate", cooking.ticket);
      return;
    }
    closeCooking();
    void act({ action: "restaurant-pick-up", ticket: cooking.ticket }).then((result) => setNotice(result.ok ? null : result.message));
  } : undefined;

  const ui = (
    <>
      {!managerLine && controls}
      {active && !owner && !managerLine && !paidOrder && !expired && (
        <p className="sa-restaurant-strip" role="status">
          {notice ?? (live?.till.takings ? `Talk to Marlowe at the desk to collect ${live.till.takings} Gold.` : "Talk to Marlowe at the desk.")}
        </p>
      )}
      {active && live && (owner || paidOrder || expired) && !arrange.buildMode && <RoomStrip state={live} now={now} notice={notice} expired={expired} working={managerApproved}
        pinned={pinned} onPin={id => setPinned(id === pinned ? null : id)} />}
      {managerLine && active && (
        <div className="sa-dock">
          <RestaurantManagerDialogue
            line={managerLine}
            approved={managerApproved}
            busy={busy}
            workLabel={workLabel}
            deskLabel={owner ? (venue === "bakery" ? "Check the till" : "Open the desk")
              : live?.till.takings ? "Wages and sale" : venue === "bakery" ? "Bread and sale" : "Ask about buying"}
            fixLabel={owner ? managerFixLabel(managerContext) : null}
            onFix={() => {
              const { where } = managerContext.status;
              setManagerTalk(null);
              if (where === "arrange") openTray();
              else if (where) setDesk({ tab: where, focus: null });
            }}
            onShift={() => void reply("work")}
            onDesk={() => void reply("desk")}
            onClose={() => { if (!busy) setManagerTalk(null); }}
          />
        </div>
      )}
      {selling && active && view && !view.owned && <RestaurantSaleSheet venue={venue} state={live} price={view.price} gold={gold} unlimitedGold={unlimitedGold} act={act} onClose={closeSale} />}
      {desk && active && view?.owned && live && (
        <RestaurantDesk
          businesses={businesses}
          view={view}
          state={live}
          now={now}
          tab={desk.tab}
          onTab={(tab, focus = null) => setDesk({ tab, focus })}
          focus={desk.focus}
          gold={gold}
          unlimitedGold={unlimitedGold}
          inventory={inventory}
          flour={flour}
          act={act}
          onArrange={() => {
            setDesk(null);
            if (serving) setNotice("Guests are being served. Move things when the shift is over.");
            else openTray();
          }}
          onClose={closeDesk}
        />
      )}
      {receipt && active && live && venue === "restaurant" && state?.shift.chef?.last.id === receipt.id && (
        <RestaurantReview
          state={live}
          ticket={receipt}
          servedAt={state.shift.chef.last.servedAt}
          now={now}
          onClose={() => setReceipt(null)}
          onNext={async () => {
            const result = await act({ action: "restaurant-work" });
            setReceipt(null);
            if (!result.ok) setNotice(result.message);
          }}
        />
      )}
      {receipt && active && live && venue === "bakery" && (
        <BakeryReceipt
          state={live}
          now={now}
          ticket={receipt}
          onClose={() => setReceipt(null)}
          onAction={async action => {
            const result = await act({ action });
            // Collecting wages leaves the next order one tap away.
            if (action === "restaurant-work" || !result.ok) setReceipt(null);
            if (!result.ok) setNotice(result.message);
            else if (result.restaurantPaid) setNotice(`Collected ${result.restaurantPaid} Gold.`);
          }}
        />
      )}
      {cooking && state && venue === "bakery" && (
        <BakeryGame
          key={`${cooking.ticket}:${cooking.step}`}
          ticket={cooking.order}
          recipes={cooking.recipes}
          previous={state.shift.regulars?.find(r => r.guest === cooking.order.guest)}
          seed={state.seed}
          step={cooking.step}
          seconds={mine?.until ? Math.max(0, Math.ceil((mine.until - now) / 1000)) : null}
          onDone={(inputs) => handIn(cooking, inputs)}
          onClose={closeCooking}
          onNext={nextStation}
        />
      )}
      {cooking && state && venue !== "bakery" && (
        <RestaurantCookGame
          key={`${cooking.ticket}:${cooking.step}`}
          step={cooking.step}
          dish={cooking.order.dish}
          service={{ ticket: cooking.order, hints: platingHints(state.shift.chef, cooking.order.dish), now }}
          onNext={nextStation}
          seed={mine ? cookSeed(state.seed, mine) : null}
          onDone={(presses, seed) => handIn(cooking, presses, seed)}
          onClose={closeCooking}
        />
      )}
    </>
  );

  return { scene, ghost: arrange.ghost, buildMode: arrange.buildMode, onBuildTap: arrange.onBuildTap, cancel: arrange.cancel, onTap, onStaffTap, ui };
}

function RoomStrip({ state, now, notice, expired, working, pinned, onPin }: {
  state: RestaurantState; now: number; notice: string | null; expired: Ticket | null; working: boolean;
  pinned: string | null; onPin: (id: string) => void;
}) {
  const { employee, venue } = state.shift;
  const bakery = venue === "bakery";
  const { title, fix, where }: RestaurantStatus = employee
    ? { title: "Paid shift", fix: "Talk to Marlowe for wages or another order." }
    : restaurantStatus(state, now);
  const { tickets, waiting } = state.shift;
  const open = tickets.filter((ticket) => ticket.step !== "eat" && ticket.step !== "clear");
  const carried = carriedPlate(tickets);
  const ready = plateToPickUp(tickets);
  const selected = open.find(t => t.id === pinned && t.step !== "serve");
  const featured = carried ?? ready ?? selected ?? open[0];
  let hint = open.length > 0 ? null : working && where === "hiring" ? "You have the kitchen. Orders show up here." : fix;
  if (employee && open[0]) {
    const station = open[0].step === "prep" ? "prep board" : open[0].step === "cook" ? (bakery ? "oven" : "stove") : (bakery ? "bakery counter" : "pass-through counter");
    hint = `${dishLabel(open[0].dish)} · Use the ${station}.`;
  }
  if (expired) hint = `${guestName(expired.guest)} couldn’t wait any longer, so that order is gone. It still counts toward your ${MAX_PAID_ORDERS} for the day.`;
  if (selected) hint = `${dishLabel(selected.dish)} first at the ${selected.step === "prep" ? "prep board" : selected.step === "cook" ? "stove" : "counter"}.`;
  if (ready) hint = bakery ? "Pick up the box at the counter." : "Pick up the order at the pass-through counter.";
  if (carried) {
    const pickup = restaurantPlan(state.layout, state.shift.venue).seats.find((seat) => seat.id === carried.seat)?.pickup;
    hint = `Carrying ${dishLabel(carried.dish)}. Serve the guest at the marked ${pickup ? "pickup spot" : "seat"}.`;
  }
  const say = notice ?? hint;
  return (
    <section className="sa-restaurant-strip" aria-label={state.shift.venue === "bakery" ? "The bakery" : "The restaurant"}>
      <div className="sa-restaurant-strip-head">
        <strong>{title}</strong>
        {!bakery && featured && <span>{guestName(featured.guest)} · ★ {STATIONS[guestRequest(featured.guest)]} 85%</span>}
        {!bakery && !employee && state.shift.chef && <span>Last ★ {state.shift.chef.last.stars}/3 · {state.shift.chef.streak} in a row</span>}
        {waiting.length > 0 && <span>{waiting.length} at the door</span>}
      </div>
      {open.length > 0 && (
        <ul className="sa-restaurant-tickets" aria-label="Orders">
          {open.slice(0, SHOWN_TICKETS).map((ticket) => (
            <li key={ticket.id} className={clsx(ticket.by === null && "is-waiting")} title={dishLabel(ticket.dish)}>
              {!employee && !bakery && working && ticket.step !== "serve" ? (
                <button type="button" aria-pressed={ticket === selected}
                  aria-label={`Prioritize ${guestName(ticket.guest)}’s ${dishLabel(ticket.dish)}`}
                  onClick={() => onPin(ticket.id)}>
                  <RestaurantPicture name={platePicture(ticket.dish)} width={32} height={28} />
                </button>
              ) : <RestaurantPicture name={platePicture(ticket.dish)} width={32} height={28} />}
              <span>{ticket === carried ? "Carrying" : ticketLabel(ticket, bakery)}</span>
              <span>{Math.max(0, Math.ceil(((ticket === carried && ticket.until !== null ? ticket.until : ticket.orderedAt + (employee ? EMPLOYEE_PATIENCE : SERVICE.foodPatience)) - now) / 1000))}s</span>
            </li>
          ))}
          {open.length > SHOWN_TICKETS && <li className="is-more">+{open.length - SHOWN_TICKETS}</li>}
        </ul>
      )}
      {say && (
        <p className={clsx("sa-grocery-note", say === fix && !employee && "is-warn")} role="status">
          {say}
        </p>
      )}
    </section>
  );
}
