"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { panelSound } from "@/lib/audio/stackacres-sfx";
import type { Action } from "@/lib/stackacres/farm-actions";
import type { Cell } from "@/lib/stackacres/grocery-layout";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { gameHourAt } from "@/lib/stackacres/clock";
import { inService, restaurantStatus, settleRestaurant, type RestaurantState, type RestaurantView } from "@/lib/stackacres/restaurant";
import { COOK_MIN_MS, type CookStep } from "@/lib/stackacres/restaurant-cooking";
import { restaurantPlan } from "@/lib/stackacres/restaurant-layout";
import { managerCanWork, managerGreeting, managerNeedsLine, managerShiftOffer } from "@/lib/stackacres/restaurant-manager";
import { dishLabel, platePicture, type Venue, type DishId } from "@/lib/stackacres/restaurant-menu";
import { EMPLOYEE_PATIENCE, SERVICE, YOU, carriedPlate, cookSeed, plateToPickUp, shiftAt, ticketFor, ticketStatus, type TicketStatus } from "@/lib/stackacres/restaurant-shift";
import { RestaurantPicture } from "./grocery-art";
import { useRestaurantArrange } from "./restaurant-arrange";
import { RestaurantCookGame } from "./restaurant-cook-game";
import { RestaurantDesk, type RestaurantDeskProps, type RestaurantTab } from "./restaurant-desk";
import { RestaurantManagerDialogue } from "./restaurant-manager-dialogue";
import { RestaurantSaleSheet } from "./restaurant-sale-sheet";
import type { ContractActionResult } from "./TownContractsModal";
import type { RestaurantGhost, RestaurantTap } from "./world-contract";

/**
 * Everything the restaurant puts on the farm screen: the sale sheet, the desk, arranging, cooking, and the strip
 * of open orders along the top while the farmer is in the room. While he is there it also tells the server so,
 * which is what has the shift played out ticket by ticket instead of being worked out in one go.
 */

const TICK_MS = 500;
/** How often the server is told he is still in the room, and how long before the doors open that starts. */
const ATTEND_EVERY_MS = 15_000;
const ATTEND_AHEAD_MS = 20_000;
/** Left between the server starting its clock on a round and the round being handed in. */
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

interface Cooking {
  ticket: string;
  step: CookStep;
  dish: DishId;
  /** Set once the round is handed in or walked away from, so neither happens twice. */
  over: boolean;
  /** The kitchen's answer to taking the ticket. */
  taken: Promise<ContractActionResult>;
  takenAt: number;
}

export interface RestaurantShell {
  scene: RestaurantState | null;
  ghost: RestaurantGhost | null;
  buildMode: boolean;
  onBuildTap: (tile: Cell) => void;
  cancel: () => void;
  onTap: (what: RestaurantTap) => void;
  onStaffTap: (name: string) => void;
  ui: ReactNode;
}

export function useRestaurant({
  view,
  businesses,
  venue,
  onEnter,
  onDismissSale,
  here,
  gold,
  unlimitedGold,
  inventory,
  act: send,
  farmNow,
  farmerTile,
}: {
  view: RestaurantView | null;
  businesses: RestaurantDeskProps["businesses"];
  venue: Venue;
  onEnter: () => void;
  onDismissSale: () => void;
  /** The farmer is in the room. */
  here: boolean;
  gold: number;
  unlimitedGold: boolean;
  inventory: StackAcresInventory;
  act: (action: Action) => Promise<ContractActionResult>;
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
  const [notice, setNotice] = useState<string | null>(null);
  const [managerLine, setManagerLine] = useState<string | null>(null);
  const [managerApproved, setManagerApproved] = useState(false);
  const active = here && state !== null;
  if (!here && desk) setDesk(null);

  const stateRef = useRef(state);
  const cookingRef = useRef(cooking);
  const activeBefore = useRef(false);
  useLayoutEffect(() => {
    stateRef.current = state;
    cookingRef.current = cooking;
  });

  const managerContext = useMemo(() => ({
    hour: gameHourAt(now, 0),
    status: state ? restaurantStatus(state, now) : { title: "Closed", fix: "The manager is still setting up." },
    staffCount: state?.staff.length ?? 0,
    hasOpenOrders: Boolean(state?.shift.tickets.length || state?.shift.waiting.length),
    employeeShift: Boolean(state?.shift.employee),
  }), [now, state]);
  const openManager = useCallback(() => setManagerLine(managerGreeting(managerContext)), [managerContext]);
  const askManagerForShift = useCallback(() => {
    if (managerCanWork(managerContext) || !managerContext.status.fix) setManagerApproved(true);
    setManagerLine(managerShiftOffer(managerContext));
    setNotice(managerContext.status.fix && !managerCanWork(managerContext) ? "Marlowe needs the room ready first." : "Marlowe put you on the floor.");
  }, [managerContext]);
  const askManagerNeeds = useCallback(() => setManagerLine(managerNeedsLine(managerContext)), [managerContext]);
  const openManagerDesk = useCallback(() => {
    setManagerLine(null);
    setDesk({ tab: "till", focus: null });
  }, []);

  useEffect(() => {
    if (!active) {
      activeBefore.current = false;
      return;
    }
    if (activeBefore.current) return;
    activeBefore.current = true;
    const timer = window.setTimeout(() => {
      setManagerApproved(false);
      setManagerLine(null);
      openManager();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [active, openManager]);

  const attendedAt = useRef(Number.NEGATIVE_INFINITY);
  useEffect(() => {
    if (!active && !selling) return;
    const tick = () => {
      const at = farmNow();
      setNow(at);
      const shift = stateRef.current?.shift;
      if (!active || !managerApproved || !shift || shift.employee || document.hidden || Math.abs(at - attendedAt.current) < ATTEND_EVERY_MS) return;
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
  }, [active, selling, act, farmNow, managerApproved]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const live = useMemo(() => (state ? settleRestaurant(state, now) : null), [state, now]);
  const serving = live !== null && inService(live, now);
  const arrange = useRestaurantArrange({ active: active && !!view?.owned, serving, state, gold, unlimitedGold, act, farmerTile });

  /** Puts the ticket back, once the kitchen has answered about taking it. */
  const walkAway = useCallback(
    (from: Cooking) => {
      if (from.over) return;
      from.over = true;
      void from.taken.then((taken) => (taken.ok ? act({ action: "restaurant-drop" }) : null));
    },
    [act],
  );
  const closeCooking = useCallback(() => {
    if (cookingRef.current) walkAway(cookingRef.current);
    setCooking(null);
  }, [walkAway]);
  // Out of the room by whatever way: the pan is let go.
  useEffect(() => {
    if (here) return;
    const left = cookingRef.current;
    if (!left) return;
    walkAway(left);
    const timer = window.setTimeout(() => setCooking(null), 0);
    return () => window.clearTimeout(timer);
  }, [here, walkAway]);

  /** The last round on its way to the server: the next ticket is asked for after it lands. */
  const handingIn = useRef<Promise<unknown>>(Promise.resolve());
  const startCooking = useCallback(
    (step: CookStep) => {
      const saved = stateRef.current;
      if (!saved || cookingRef.current) return;
      if (!managerApproved) {
        openManager();
        setNotice("Check in with Marlowe before taking a station.");
        return;
      }
      const at = farmNow();
      const { shift } = settleRestaurant(saved, at);
      const ticket = ticketFor(shift.tickets, step, restaurantPlan(saved.layout));
      if (!ticket) {
        setNotice(NOTHING_TO[step]);
        return;
      }
      const round: Cooking = { ticket: ticket.id, step, dish: ticket.dish, over: false, takenAt: 0, taken: Promise.resolve({ ok: false, message: "" }) };
      round.taken = handingIn.current.then(() => act({ action: "restaurant-cook", ticket: ticket.id }));
      setCooking(round);
      void round.taken.then((taken) => {
        round.takenAt = performance.now();
        if (taken.ok || round.over) return;
        round.over = true;
        setCooking((was) => (was === round ? null : was));
        setNotice(taken.message);
      });
    },
    [act, farmNow, managerApproved, openManager],
  );
  const handIn = (round: Cooking, presses: number[]) => {
    round.over = true;
    const wait = Math.max(0, COOK_MIN_MS[round.step] + HAND_IN_MARGIN_MS - (performance.now() - round.takenAt));
    handingIn.current = new Promise((resolve) => window.setTimeout(resolve, wait))
      .then(() => act({ action: "restaurant-dish-up", ticket: round.ticket, presses }))
      .then((result) => {
        if (!result.ok) setNotice(result.message);
        else if (!presses.length && state?.shift.employee) setNotice("Play the round to earn wages. Try the station again.");
      });
  };

  const forSale = view !== null && !view.owned;
  const onTap = useCallback(
    (what: RestaurantTap) => {
      if (typeof what === "object" || what === "plate") {
        if (!managerApproved) {
          openManager();
          setNotice("Check in with Marlowe before handling an order.");
          return;
        }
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
            setNotice(result.ok ? "Order served." : result.message);
          } else if (carried) {
            setNotice("Take this plate to the marked guest.");
          } else {
            const ready = plateToPickUp(tickets);
            if (!ready) {
              startCooking("plate");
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
      if (what === "bakery" || what === "sign" || forSale) setSelling(true);
      else if (what === "desk") openManager();
      else setDesk({ tab: what === "fridge" ? "fridge" : "till", focus: null });
    },
    [act, farmNow, forSale, managerApproved, openManager, startCooking],
  );
  const onStaffTap = useCallback((name: string) => setDesk({ tab: "staff", focus: name }), []);

  // The room draws anything just put down in its new place without waiting for the server.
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
    if (!here) onDismissSale();
  }, [here, onDismissSale]);

  const ui = (
    <>
      {controls}
      {active && state.shift.employee && (
        <button type="button" className="sa-build-open" onClick={() => setSelling(true)}>
          {state.till.takings ? `Collect ${state.till.takings} Gold` : "Shift board"}
        </button>
      )}
      {active && live && !arrange.buildMode && <RoomStrip state={live} now={now} notice={notice} />}
      {managerLine && active && (
        <div className="sa-dock">
          <RestaurantManagerDialogue
            line={managerLine}
            approved={managerApproved}
            onShift={askManagerForShift}
            onNeeds={askManagerNeeds}
            onDesk={openManagerDesk}
            onClose={() => setManagerLine(null)}
          />
        </div>
      )}
      {selling && view && !view.owned && <RestaurantSaleSheet venue={venue} state={live} onWork={() => {
        setSelling(false);
        if (!here) onEnter();
      }} price={view.price} gold={gold} unlimitedGold={unlimitedGold} act={act} onClose={closeSale} />}
      {desk && active && view?.owned && live && (
        <RestaurantDesk
          businesses={businesses}
          view={view}
          state={live}
          now={now}
          tab={desk.tab}
          onTab={(tab) => setDesk({ tab, focus: null })}
          focus={desk.focus}
          gold={gold}
          unlimitedGold={unlimitedGold}
          inventory={inventory}
          act={act}
          onArrange={() => {
            setDesk(null);
            if (serving) setNotice("Guests are being served. Move things when the shift is over.");
            else openTray();
          }}
          onClose={closeDesk}
        />
      )}
      {cooking && state && (
        <RestaurantCookGame
          key={`${cooking.ticket}:${cooking.step}`}
          step={cooking.step}
          dish={cooking.dish}
          seed={mine ? cookSeed(state.seed, mine) : null}
          onDone={(presses) => handIn(cooking, presses)}
          onClose={closeCooking}
        />
      )}
    </>
  );

  return { scene, ghost: arrange.ghost, buildMode: arrange.buildMode, onBuildTap: arrange.onBuildTap, cancel: arrange.cancel, onTap, onStaffTap, ui };
}

/** The shift, who is waiting and the orders that still need the kitchen, or what stops the doors opening. */
function RoomStrip({ state, now, notice }: { state: RestaurantState; now: number; notice: string | null }) {
  const { employee } = state.shift;
  const { title, fix } = employee
    ? { title: "Paid shift", fix: "Open the shift board for wages or another order." }
    : restaurantStatus(state, now);
  const { tickets, waiting } = state.shift;
  const open = tickets.filter((ticket) => ticket.step !== "eat" && ticket.step !== "clear");
  const carried = carriedPlate(tickets);
  const ready = plateToPickUp(tickets);
  let hint = open.length === 0 ? fix : null;
  if (employee && open[0]) {
    const station = open[0].step === "prep" ? "prep board" : open[0].step === "cook" ? "stove" : "pass-through counter";
    hint = `${dishLabel(open[0].dish)} · Use the ${station}.`;
  }
  if (ready) hint = "Pick up the order at the pass-through counter.";
  if (carried) hint = `Carrying ${dishLabel(carried.dish)}. Serve the guest at the marked seat.`;
  const say = notice ?? hint;
  return (
    <section className="sa-restaurant-strip" aria-label={state.shift.venue === "bakery" ? "The bakery" : "The restaurant"}>
      <div className="sa-restaurant-strip-head">
        <strong>{title}</strong>
        {waiting.length > 0 && <span>{waiting.length} at the door</span>}
      </div>
      {open.length > 0 && (
        <ul className="sa-restaurant-tickets" aria-label="Orders">
          {open.slice(0, SHOWN_TICKETS).map((ticket) => (
            <li key={ticket.id} className={clsx(ticket.by === null && "is-waiting")} title={dishLabel(ticket.dish)}>
              <RestaurantPicture name={platePicture(ticket.dish)} width={32} height={28} />
              <span>{ticket === carried ? "Carrying" : ticket.by === null && ticket.step === "cook" ? "To cook" : ticket.by === null && ticket.step === "plate" ? "To plate" : STATUS_WORDS[ticketStatus(ticket)]}</span>
              <span>{Math.max(0, Math.ceil(((ticket === carried && ticket.until !== null ? ticket.until : ticket.orderedAt + (employee ? EMPLOYEE_PATIENCE : SERVICE.foodPatience)) - now) / 1000))}s</span>
            </li>
          ))}
          {open.length > SHOWN_TICKETS && <li className="is-more">+{open.length - SHOWN_TICKETS}</li>}
        </ul>
      )}
      {say && (
        <p className={clsx("sa-grocery-note", !notice && "is-warn")} role="status">
          {say}
        </p>
      )}
    </section>
  );
}
