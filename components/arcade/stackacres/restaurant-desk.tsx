"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Coins, Refrigerator, UserPlus, Users, UtensilsCrossed, X, type LucideIcon } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import type { Action } from "@/lib/stackacres/farm-actions";
import { untilNextExchangeDay } from "@/lib/stackacres/exchange";
import { serverNow } from "@/lib/stackacres/server-clock";
import type { GroceryView } from "@/lib/stackacres/grocery";
import { loungeStockTotal, type LoungeView } from "@/lib/stackacres/lounge";
import { hiringFee, hourlyWage } from "@/lib/stackacres/grocery-crew";
import type { FlourChoices } from "@/lib/stackacres/flour-choice";
import { FlourImpact } from "./flour-choices";
import styles from "./flour-choices.module.css";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemIcon, machineItemLabel, machineItemPlural, type MachineItemId } from "@/lib/stackacres/machine-items";
import { RESTAURANT_MAX_STAFF, inService, restaurantStatus, restaurantTillPay, type RestaurantState, type RestaurantView } from "@/lib/stackacres/restaurant";
import { awayForecast, realWait } from "@/lib/stackacres/restaurant-forecast";
import { restaurantPlan } from "@/lib/stackacres/restaurant-layout";
import {
  BAKED_DISHES,
  platePicture,
  DISH_IDS,
  INGREDIENTS,
  MENU_RULES,
  SHIFT_IDS,
  deliveredCost,
  deliveryLossLine,
  deliveryPrice,
  dishInputs,
  dishLabel,
  dishPrice,
  fridgeTotal,
  platesFromFarm, platesLeft,
  type DishId,
  type ShiftId,
} from "@/lib/stackacres/restaurant-menu";
import { awayForecast as guestsAhead, fridgeForADay, fridgeWarning, whyGuestsLeft } from "@/lib/stackacres/restaurant-guests";
import { ROLE_LABELS, SERVICE, guestsFor, hoursFor, paceOf, STAFF_ROLES, crewPace, tipRate, wagesPerRealHour, type StaffRole } from "@/lib/stackacres/restaurant-shift";
import { storePerson, type StorePerson } from "@/lib/stackacres-td/store-cast";
import { BakeryBook } from "./bakery-book";
import { ChefBookPanel } from "./restaurant-review";
import { BakerySales, BakeryStock } from "./bakery-till";
import bakeryStyles from "./bakery-game.module.css";
import { RestaurantPicture, StaffPortrait } from "./grocery-art";
import { PersonFacts, firstName } from "./grocery-desk";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import type { FarmActionResult } from "./farm-action-result";
import { PayKey } from "./shop-parts";
import { wholeNumber } from "@/lib/stackacres/maths";

export type RestaurantTab = "till" | "menu" | "fridge" | "staff" | "hiring";

const TABS: readonly { id: RestaurantTab; label: string; icon: LucideIcon }[] = [
  { id: "till", label: "Till", icon: Coins },
  { id: "menu", label: "Menu", icon: UtensilsCrossed },
  { id: "fridge", label: "Fridge", icon: Refrigerator },
  { id: "staff", label: "Staff", icon: Users },
  { id: "hiring", label: "Hiring", icon: UserPlus },
];

type Act = (action: Action) => Promise<FarmActionResult>;

export interface RestaurantDeskProps {
  businesses: {
    restaurant: RestaurantView | null;
    bakery: RestaurantView | null;
    grocery: GroceryView | null;
    lounge: LoungeView | null;
  };
  view: RestaurantView;
  state: RestaurantState;
  now: number;
  tab: RestaurantTab;
  onTab: (tab: RestaurantTab, focus?: string | null) => void;
  focus: string | null;
  gold: number;
  unlimitedGold: boolean;
  inventory: StackAcresInventory;
  flour: FlourChoices;
  act: Act;
  onArrange: () => void;
  onClose: () => void;
}

const count = wholeNumber;

function usePress(act: Act) {
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ key: string; text: string } | null>(null);
  const press = async (key: string, action: Action): Promise<FarmActionResult> => {
    setBusy(key);
    setRefused(null);
    const result = await act(action);
    setBusy(null);
    if (!result.ok) setRefused({ key, text: result.message });
    return result;
  };
  const said = (key: string) => (refused?.key === key ? <p className="sa-grocery-said is-bad" role="alert">{refused.text}</p> : null);
  return { busy, press, said };
}

const HELD_BY: Readonly<Record<Exclude<ReturnType<typeof crewPace>["heldBy"], "closed">, string>> = {
  cook: "Another cook would feed more guests.",
  server: "Another server would feed more guests.",
  host: "Another host would seat guests faster.",
  stoves: "Another stove would feed more guests.",
  seats: "More tables and chairs would feed more guests.",
};

function BusinessSummary({ businesses }: Pick<RestaurantDeskProps, "businesses">) {
  const { grocery, lounge } = businesses;
  return (
    <details className="sa-grocery-card">
      <summary>My businesses · last farm update</summary>
      {(["restaurant", "bakery"] as const).map((venue) => {
        const view = businesses[venue];
        const state = view?.state;
        return (
          <p key={venue} className="sa-grocery-note">
            <strong>{venue === "bakery" ? "Bakery" : "Restaurant"}</strong>{" · "}
            {view?.owned && state ? (
              <>{restaurantStatus(state, state.shift.at).title} · {state.staff.length} staff · {fridgeTotal(state.fridge)} in stock · {count(restaurantTillPay(state.till))} Gold after wages</>
            ) : view && `For sale · ${count(view.price)} Gold`}
          </p>
        );
      })}
      {grocery?.owned && (
        <p className="sa-grocery-note"><strong>Market</strong> · {grocery.staff.length} staff · {grocery.stockBins.produce > 0 ? `stock worth ${count(grocery.stockRetailValue)} Gold` : "no produce to sell"} · {count(grocery.loanOwed)} Gold owed</p>
      )}
      {lounge?.owned && (
        <p className="sa-grocery-note"><strong>Lantern Lounge</strong> · {loungeStockTotal(lounge.stock)} meals in the kitchen · {lounge.servesPerHour} servings a real hour · {count(lounge.till.pay)} Gold in till</p>
      )}
    </details>
  );
}

function TillTab({ state, businesses, now, act, onTab, onArrange }: Pick<RestaurantDeskProps, "businesses" | "state" | "now" | "act" | "onTab" | "onArrange">) {
  const { busy, press, said } = usePress(act);
  const [paid, setPaid] = useState<number | null>(null);
  const pay = restaurantTillPay(state.till);
  const lasts = SERVICE.tillDays * STACKACRES_DAY_MS;
  const filled = Math.max(0, Math.min(1, (now - state.till.openedAt) / lasts));
  const full = filled >= 1;
  const plan = restaurantPlan(state.layout, state.shift.venue);
  const pace = crewPace({ plan, staff: state.staff });
  const wages = wagesPerRealHour(state.staff);
  const status = restaurantStatus(state, now);
  const SHIFTS = hoursFor(state.shift.venue);
  const busiest = Math.max(...SHIFT_IDS.map((shift) => guestsFor(shift, plan.seats.length, state.shift.venue) / (SHIFTS[shift].closes - SHIFTS[shift].opens)));
  const bakery = state.shift.venue === "bakery";
  const caseReady = bakery && !status.fix && !state.staff.some(hire => hire.role === "cook");
  const away = awayForecast(state);
  const caseEmpties = SHIFT_IDS.some((shift) => state.menu[shift].some((dish) => platesLeft(state.fridge, dish) > 0))
    ? "the case is empty, and with no cook the fridge stays as it is"
    : "the case is empty";
  const foodGoes = away !== null && away.runsOut && away.guests > 0 ? away : null;
  // More hands only help while there is food left for them to serve.
  const slow = !caseReady && !foodGoes && status.fix === null && pace.heldBy !== "closed" && pace.perHour < busiest;
  const low = status.fix || full ? null : fridgeWarning(guestsAhead(state, now));
  const why = state.shift.lost > 0 ? whyGuestsLeft(state.shift) : null;
  const advice = status.fix ?? low ?? (slow && pace.heldBy !== "closed" ? HELD_BY[pace.heldBy] : null);

  const empty = async () => {
    setPaid(null);
    const result = await press("till", { action: "restaurant-collect" });
    if (result.ok) setPaid(result.restaurantPaid ?? pay);
  };

  const collectButton = (
    <button type="button" className="sa-cta sa-grocery-empty" disabled={(pay <= 0 && !full) || busy !== null} onClick={() => void empty()}>
      {busy ? "Emptying…" : "Empty the till"}
    </button>
  );
  const refillButton = (
    <button type="button" className="sa-cta" onClick={() => onTab("fridge")}>Fill the fridge</button>
  );
  const feedback = said("till") ?? (paid !== null && (
    <p className={clsx("sa-grocery-said", paid > 0 ? "is-good" : "is-bad")} role="status">
      {paid > 0 ? `${count(paid)} Gold went into your wallet.` : "The wages took it all this time."}
    </p>
  ));

  const guidance = (
    <section className={clsx("sa-grocery-card sa-grocery-advice", advice && "is-hold")} aria-label="What to do next">
      <div className="sa-grocery-advice-text">
        <p className="sa-grocery-kicker">{status.title}</p>
        {foodGoes && !status.fix ? (<>
          {low && <p>{low}</p>}
          <p>
            Leave now and {caseReady ? "the case" : "the crew"} feeds {count(foodGoes.guests)} more {foodGoes.guests === 1 ? "guest" : "guests"} in{" "}
            {realWait(foodGoes.fedUntil - now)}. Then {caseReady ? caseEmpties : "the food is gone"}.
            {foodGoes.payWhenFull < foodGoes.payThen && ` The till holds ${count(foodGoes.payThen)} Gold at that point, and wages shrink it after.`}
          </p>
        </>) : <p>{advice ?? (caseReady ? "Pickup guests can buy from the case while you’re away, even without a cook." : "The crew can feed everyone who comes in.")}</p>}
      </div>
      <div className="sa-grocery-advice-keys">
        <button type="button" className="sa-cta" onClick={onArrange}>
          Arrange the room
        </button>
        {!bakery && refillButton}
      </div>
    </section>
  );

  return (
    <div className={clsx("sa-grocery-till", bakery && bakeryStyles.desk)}>
      {!bakery && guidance}
      <section className={clsx("sa-grocery-card sa-grocery-till-card", bakery && bakeryStyles.till)} aria-label="The till">
        <p className="sa-grocery-kicker">{bakery ? "After wages · since last collection" : "In the till"}</p>
        <p className={clsx("sa-grocery-till-amount", bakery && bakeryStyles.amount)}>
          <StackAcresPixelIcon name="coin" />
          <strong>{count(pay)}</strong>
          {bakery && collectButton}
        </p>
        {bakery ? <>{feedback}<BakerySales state={state} /></> : (
          <p className="sa-grocery-till-split">
            Takings {count(state.till.takings)} <span aria-hidden="true">·</span> Wages {count(state.till.wages)}
          </p>
        )}
        <div className="sa-grocery-bar" role="progressbar" aria-label="How full the till is" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(filled * 100)}>
          <span style={{ width: `${filled * 100}%` }} />
        </div>
        <p className={clsx("sa-grocery-note", full && "is-warn")}>
          {full ? "The till is full, so the doors are shut. Empty it to open again." : "It holds 24 real hours of takings, then the doors shut until you empty it. Sleeping skips the kitchen ahead too: guests, wages and the till."}
        </p>
        {!bakery && <>{collectButton}{feedback}</>}
      </section>

      {bakery && <BakeryStock state={state} onBook={() => onTab("menu", "book")} refill={refillButton} />}
      {bakery && guidance}
      <section className="sa-grocery-card" aria-label="How service is going">
        <p className="sa-grocery-kicker">Since you last emptied it</p>
        <dl className="sa-grocery-hourly">
          <div className="is-good">
            <dt>Fed</dt>
            <dd>{count(state.shift.served)}</dd>
          </div>
          <div className={state.shift.lost > 0 ? "is-bad" : undefined}>
            <dt>Left hungry</dt>
            <dd>{count(state.shift.lost)}</dd>
          </div>
          <div>
            <dt>Wages a real hour</dt>
            <dd>{count(wages)}</dd>
          </div>
        </dl>
        {why && <p className="sa-grocery-note is-warn">{why}</p>}
        <div className="sa-grocery-meter">
          <span>Ambiance</span>
          <div className="sa-grocery-bar is-appeal" aria-hidden="true">
            <span style={{ width: `${(tipRate(plan.ambiance) / SERVICE.tipMax) * 100}%` }} />
          </div>
          <strong>+{Math.round(tipRate(plan.ambiance) * 100)}%</strong>
        </div>
        <p className="sa-grocery-note">
          Decor brings tips, up to +{Math.round(SERVICE.tipMax * 100)}% of the bill. Slow food shrinks them. Cooking a plate yourself adds up to +
          {Math.round(SERVICE.qualityBonus * 100)}%.
        </p>
      </section>
      {!bakery && <ChefBookPanel book={state.shift.chef} />}
      <BusinessSummary businesses={businesses} />
      <p className="sa-grocery-foot">Collected so far: {count(state.collected)} Gold</p>
    </div>
  );
}

const SERVING = "Guests are being served. This can change when the shift is over.";

function MenuTab({ state, now, act, focus, inventory }: Pick<RestaurantDeskProps, "inventory" | "state" | "now" | "act" | "focus">) {
  const { busy, press, said } = usePress(act);
  const [shift, setShift] = useState<ShiftId>("lunch");
  const locked = inService(state, now);
  const SHIFTS = hoursFor(state.shift.venue);
  const menu = state.menu[shift];
  const toggle = (dish: DishId) => {
    const dishes = menu.includes(dish) ? menu.filter((other) => other !== dish) : [...menu, dish];
    void press("menu", { action: "restaurant-menu", shift, dishes });
  };
  return (
    <div>
      {state.shift.venue === "bakery" && <>
        <BakeryBook state={state} open={focus === "book"} busy={busy !== null} stock={recipe => void press("display", { action: "restaurant-display", ...recipe })}/>
        {said("display")}
      </>}
      <div className="sa-restaurant-picks" role="group" aria-label="Which menu">
        {SHIFT_IDS.map((id) => (
          <button key={id} type="button" className={clsx("sa-restaurant-pick", id === shift && "is-on")} aria-pressed={id === shift} onClick={() => setShift(id)}>
            {SHIFTS[id].label}
          </button>
        ))}
      </div>
      <p className="sa-grocery-intro">
        {menu.length} of {MENU_RULES.dishesPerMenu} dishes on the {SHIFTS[shift].label.toLowerCase()} menu.
      </p>
      {locked && <p className="sa-grocery-note is-warn">{SERVING}</p>}
      {said("menu")}
      <ul className="sa-restaurant-dishes">
        {(state.shift.venue === "bakery" ? BAKED_DISHES : DISH_IDS).map((dish) => {
          const on = menu.includes(dish);
          const plates = platesLeft(state.fridge, dish);
          const farm = platesFromFarm(state.fridge, inventory, dish);
          const delivered = deliveredCost(dish);
          return (
            <li key={dish} className={clsx("sa-restaurant-dish", on && "is-on", plates === 0 && "is-out")}>
              <RestaurantPicture name={platePicture(dish)} width={48} height={40} />
              <div>
                <h3>{dishLabel(dish)}</h3>
                <p className="sa-grocery-note">
                  {dishInputs(dish)
                    .map(({ item, quantity }) => machineItemLabel(item, quantity))
                    .join(", ")}
                </p>
                <p className={clsx("sa-restaurant-dish-facts", plates === 0 && "is-out")}>
                  <StackAcresPixelIcon name="coin" /> {dishPrice(dish).toLocaleString()} <span aria-hidden="true">·</span>{" "}
                  {plates === 0 ? "None in the fridge" : `${plates} in the fridge`}
                </p>
                {farm.more > 0 && <p className="sa-grocery-note">The farm has food for {farm.more}{plates > 0 && " more"}.</p>}
                {farm.missing.length > 0 && (
                  <p className={clsx("sa-grocery-note", on && "is-warn")}>
                    Short of {farm.missing.map(({ item, quantity }) => machineItemLabel(item, quantity)).join(", ")}
                  </p>
                )}
                {delivered !== null && <p className="sa-grocery-note">{delivered.toLocaleString()} Gold to have the Market deliver these</p>}
              </div>
              <button
                type="button"
                className={on ? "sa-sheet-close" : "sa-cta"}
                disabled={locked || busy !== null || (!on && menu.length >= MENU_RULES.dishesPerMenu)}
                onClick={() => toggle(dish)}
              >
                {on ? "Take off" : "Add"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const BATCH = 10;
/** As much of each thing as the next farm day is short of. */
const A_DAY = "day";

function FridgeTab({ state, now, inventory, flour, gold, unlimitedGold, act }: Pick<RestaurantDeskProps, "state" | "now" | "flour" | "inventory" | "gold" | "unlimitedGold" | "act">) {
  const { busy, press, said } = usePress(act);
  const total = fridgeTotal(state.fridge);
  const room = MENU_RULES.fridgeHolds - total;
  const seats = restaurantPlan(state.layout, state.shift.venue).seats.length;
  const due = SHIFT_IDS.reduce((sum, shift) => sum + guestsFor(shift, seats, state.shift.venue), 0);
  const [quantity, setQuantity] = useState<number | typeof A_DAY>(BATCH);
  const [brought, setBrought] = useState<string | null>(null);
  const wanted = new Map<MachineItemId, number>();
  for (const dish of SHIFT_IDS.flatMap((shift) => state.menu[shift])) {
    for (const { item, quantity } of dishInputs(dish)) wanted.set(item, (wanted.get(item) ?? 0) + quantity);
  }
  // Nobody cooks without a cook, so a day would seem to need nothing.
  const day = state.staff.some((hire) => hire.role === "cook") ? fridgeForADay(state, now) : null;
  const shortOf = (item: MachineItemId) => Math.max(0, (day?.get(item) ?? 0) - (state.fridge[item] ?? 0));
  const losing = deliveryLossLine(SHIFT_IDS.flatMap((shift) => state.menu[shift]));
  const allowed = state.shift.venue === "bakery"
    ? new Set(BAKED_DISHES.flatMap((dish) => dishInputs(dish).map(({ item }) => item)))
    : INGREDIENTS;
  // What ran short comes first, as it stood on opening the tab: a row must not jump away under a second tap.
  const [first] = useState(() => new Set([...wanted.keys()].filter((item) => shortOf(item) > 0)));
  const rank = (item: MachineItemId) => Number(first.has(item)) * 2 + Number(wanted.has(item));
  const items = [...allowed].sort((a, b) => rank(b) - rank(a));
  // Flour the town has asked for is left in the barn. Its own row says what taking it would do.
  const load: { item: MachineItemId; quantity: number }[] = [];
  let left = room;
  for (const item of items) {
    const quantity = item === "flour" && flour.order ? 0 : Math.min(shortOf(item), inventoryQuantity(inventory, item), left);
    if (quantity > 0) load.push({ item, quantity });
    left -= quantity;
  }
  const bringAll = async () => {
    setBrought(null);
    const done: string[] = [];
    for (const { item, quantity } of load) {
      const result = await press("all", { action: "restaurant-stock", item, quantity, from: "pack" });
      if (!result.ok) break;
      done.push(machineItemLabel(item, quantity));
    }
    if (done.length > 0) setBrought(`Brought ${done.join(", ")}.`);
  };
  return (
    <div>
      <p className="sa-grocery-intro">
        {total} of {MENU_RULES.fridgeHolds} in the fridge. Bring food from the farm, or have the Market deliver it for more than it sells for. It can&apos;t be taken back out.
        Expect {due} guests a farm day, which is 15 real minutes. Each orders one dish.
      </p>
      {losing && <p className="sa-grocery-note is-warn">{losing}</p>}
      <div className="sa-restaurant-load">
        <div className="sa-restaurant-picks" role="group" aria-label="Transfer quantity">
          {day && (
            <button type="button" className={clsx("sa-restaurant-pick", quantity === A_DAY && "is-on")} aria-pressed={quantity === A_DAY} onClick={() => setQuantity(A_DAY)}>
              A day
            </button>
          )}
          {[1, 5, BATCH, MENU_RULES.fridgeHolds].map((amount) => (
            <button key={amount} type="button" className={clsx("sa-restaurant-pick", quantity === amount && "is-on")}
              aria-pressed={quantity === amount} onClick={() => setQuantity(amount)}>
              {amount === MENU_RULES.fridgeHolds ? "Max" : amount}
            </button>
          ))}
        </div>
        {load.length > 0 && (
          <button type="button" className="sa-cta" disabled={busy !== null} onClick={() => void bringAll()}>
            {busy === "all" ? "Bringing…" : "Bring a day's food from the farm"}
          </button>
        )}
      </div>
      {brought && <p className="sa-grocery-said is-good" role="status">{brought}</p>}
      {said("all")}
      <ul className="sa-restaurant-dishes">
        {items.map((item) => {
          const have = inventoryQuantity(inventory, item);
          const short = shortOf(item);
          const amount = quantity === A_DAY ? short : quantity;
          const bring = Math.min(amount, have, room);
          const compare = item === "flour" && flour.order;
          const each = deliveryPrice(item);
          const order = Math.min(amount, room);
          const cost = (each ?? 0) * order;
          return (
            <li key={item} className={clsx("sa-restaurant-dish is-stock", wanted.has(item) && "is-on", compare && styles.fridge)}>
              <StackAcresIcon name={machineItemIcon(item) as PainterName} size={32} />
              <div>
                <h3>{machineItemPlural(item)}</h3>
                <p className="sa-restaurant-dish-facts">
                  <span>{state.fridge[item] ?? 0} here</span> <span>{have} on the farm</span>
                </p>
                {compare && (
                  <p className="sa-grocery-note" id="sa-fridge-flour">
                    Town needs {compare.quantity} Flour from the barn.
                    {bring > 0 && <FlourImpact choices={flour} amount={bring} action={`Bring ${bring}`} />}
                  </p>
                )}
                {wanted.has(item) && (
                  <p className={clsx("sa-grocery-note", short > 0 && "is-warn")}>
                    {!day ? `${wanted.get(item)} to cook one of each dish on the menu` : short > 0 ? `${short} more to last a farm day` : "Enough for a farm day"}
                  </p>
                )}
                {each === null && <p className="sa-grocery-note">The Market doesn&apos;t carry this.</p>}
                {said(item)}
              </div>
              {!(each !== null && amount === 0) && <div className="sa-restaurant-stock-keys">
                {(have > 0 || room <= 0 || each === null) && (
                  <button
                    type="button"
                    className="sa-cta"
                    aria-describedby={compare ? "sa-fridge-flour" : undefined}
                    disabled={busy !== null || bring <= 0}
                    onClick={() => void press(item, { action: "restaurant-stock", item, quantity: bring, from: "pack" })}
                  >
                    {room <= 0 ? "Fridge full" : have === 0 ? "None to bring" : `Bring ${bring}`}
                  </button>
                )}
                {each !== null && (
                  <PayKey
                    price={cost}
                    disabled={order <= 0 || (!unlimitedGold && gold < cost)}
                    busy={busy !== null}
                    tap={`Buy ${order} for ${cost.toLocaleString()}`}
                    swipe={`Swipe to buy ${order} for ${cost.toLocaleString()}`}
                    onPay={() => void press(item, { action: "restaurant-stock", item, quantity: order, from: "market" })}
                  />
                )}
              </div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RolePicker({ value, onPick, disabled, name }: { value: StaffRole; onPick: (role: StaffRole) => void; disabled: boolean; name: string }) {
  return (
    <div className="sa-restaurant-picks" role="group" aria-label={`${name}'s job`}>
      {STAFF_ROLES.map((role) => (
        <button key={role} type="button" className={clsx("sa-restaurant-pick", role === value && "is-on")} aria-pressed={role === value} disabled={disabled} onClick={() => onPick(role)}>
          {ROLE_LABELS[role].one}
        </button>
      ))}
    </div>
  );
}

function StaffTab({ state, focus, act }: Pick<RestaurantDeskProps, "state" | "focus" | "act">) {
  const { busy, press, said } = usePress(act);
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <div>
      <p className="sa-grocery-intro">
        {state.staff.length} of {RESTAURANT_MAX_STAFF} jobs filled. Wages come to <strong>{count(wagesPerRealHour(state.staff))} Gold a real hour</strong>, paid
        from the till. When you sleep, the hours you skip are paid too.
      </p>
      {state.staff.length === 0 && (
        <p className="sa-grocery-note is-warn">Nobody works here yet. Without a cook, food only gets made while you&apos;re in the kitchen.</p>
      )}
      <ul className="sa-grocery-people">
        {state.staff.map(({ name, role }) => {
          const person = storePerson(name);
          if (!person) return null;
          const first = firstName(person);
          return (
            <li key={name} className={clsx("sa-grocery-person", name === focus && "is-focus")}>
              <StaffPortrait name={name} />
              <div className="sa-grocery-person-about">
                <h3>{first}</h3>
                <p className="sa-grocery-job">{ROLE_LABELS[role].one}</p>
                <p className="sa-grocery-does">{state.shift.venue === "bakery" && role === "host" ? "Takes orders at the counter and seats café guests." : ROLE_LABELS[role].does}</p>
                <PersonFacts person={person} />
                <p className="sa-grocery-wage">Wage {hourlyWage(person)} Gold a real hour</p>
                {said(name)}
              </div>
              <div className="sa-grocery-person-keys">
                {asking === name ? (
                  <>
                    <button
                      type="button"
                      className="sa-cta is-danger"
                      disabled={busy !== null}
                      onClick={() => void press(name, { action: "restaurant-fire", name }).then(() => setAsking(null))}
                    >
                      {`Let ${first} go`}
                    </button>
                    <button type="button" className="sa-sheet-close" onClick={() => setAsking(null)}>
                      Keep
                    </button>
                    <p className="sa-grocery-note">Hiring {first} again costs {count(hiringFee(person))} Gold.</p>
                  </>
                ) : (
                  <>
                    <RolePicker name={first} value={role} disabled={busy !== null} onPick={(next) => next !== role && void press(name, { action: "restaurant-assign", name, role: next })} />
                    <button type="button" className="sa-sheet-close" onClick={() => setAsking(name)}>
                      Let go
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HiringTab({ view, state, gold, unlimitedGold, act }: Pick<RestaurantDeskProps, "view" | "state" | "gold" | "unlimitedGold" | "act">) {
  const { busy, press, said } = usePress(act);
  const needed = (["cook", "server", "host"] as const).find((role) => !state.staff.some((hire) => hire.role === role)) ?? "cook";
  const [picked, setPicked] = useState<Readonly<Record<string, StaffRole>>>({});
  const applicants = view.applicants.map((name) => storePerson(name)).filter((person): person is StorePerson => !!person);
  const full = state.staff.length >= RESTAURANT_MAX_STAFF;
  // From the last answer, not the live room, which changes twice a second.
  const { payNow, payWith } = useMemo(() => {
    const saved = view.state;
    const pays = (staff: RestaurantState["staff"]) => (saved && awayForecast({ ...saved, staff }))?.payWhenFull ?? null;
    return { payNow: saved && pays(saved.staff), payWith: pays };
  }, [view.state]);
  return (
    <div>
      <p className="sa-grocery-intro">Townsfolk looking for work today, shared by both kitchens and the Market. New faces turn up in {untilNextExchangeDay(new Date(serverNow()))}.</p>
      {full && <p className="sa-grocery-note is-warn">Every job here is filled.</p>}
      {applicants.length === 0 && <p className="sa-grocery-note">Nobody else is looking for work right now.</p>}
      <ul className="sa-grocery-applicants">
        {applicants.map((person) => {
          const first = firstName(person);
          const fee = hiringFee(person);
          const role = picked[person.name] ?? needed;
          const best = STAFF_ROLES.reduce((a, b) => paceOf(person.name, a) >= paceOf(person.name, b) ? a : b);
          const crew = [...state.staff, { name: person.name, role }];
          const capacity = crewPace({ plan: restaurantPlan(state.layout, state.shift.venue), staff: crew });
          const short = !unlimitedGold && gold < fee ? fee - gold : 0;
          const pays = payWith(crew) ?? 0;
          return (
            <li key={person.name} className="sa-grocery-applicant">
              <div className="sa-grocery-applicant-head">
                <StaffPortrait name={person.name} />
                <h3>{first}</h3>
              </div>
              <PersonFacts person={person} />
              <dl className="sa-grocery-terms">
                <div>
                  <dt>To hire</dt>
                  <dd>
                    <StackAcresPixelIcon name="coin" />
                    {count(fee)}
                  </dd>
                </div>
                <div>
                  <dt>Wage</dt>
                  <dd>
                    <StackAcresPixelIcon name="coin" />
                    {hourlyWage(person)}
                    <small>/real hour</small>
                  </dd>
                </div>
              </dl>
              <RolePicker name={first} value={role} disabled={busy !== null} onPick={(next) => setPicked((was) => ({ ...was, [person.name]: next }))} />
              <p className="sa-grocery-does">{state.shift.venue === "bakery" && role === "host" ? "Takes orders at the counter and seats café guests." : ROLE_LABELS[role].does}</p>
              <p className="sa-grocery-note">
                Best fit · {ROLE_LABELS[best].one} · {Math.round(paceOf(person.name, role) * 100)}% pace as {ROLE_LABELS[role].one}
              </p>
              <p className="sa-grocery-note">
                With this hire · {wagesPerRealHour(crew)} Gold a real hour · {capacity.perHour.toFixed(1)} guests per game hour away
              </p>
              {payNow !== null && (
                <p className={clsx("sa-grocery-note", pays < payNow && "is-warn")}>
                  Left until the till fills, with the food you have · {count(pays)} Gold, against {count(payNow)} now
                </p>
              )}
              {said(person.name)}
              <button
                type="button"
                className="sa-cta"
                disabled={full || short > 0 || busy !== null}
                onClick={() => void press(person.name, { action: "restaurant-hire", name: person.name, role })}
              >
                {busy === person.name ? "Hiring…" : short > 0 ? `Need ${count(short)} more Gold` : `Hire as ${ROLE_LABELS[role].one.toLowerCase()}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function RestaurantDesk(props: RestaurantDeskProps) {
  const { state, tab, onTab, onClose } = props;
  const bakery = state.shift.venue === "bakery";
  const title = bakery ? "The Bakery" : "The Restaurant";
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  return (
    <div className="sa-store-scrim sa-grocery-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card sa-grocery-desk" role="dialog" aria-modal="true" aria-label={`The ${state.shift.venue ?? "restaurant"}'s desk`}>
        <header className="sa-store-head">
          <UtensilsCrossed size={20} aria-hidden="true" className="sa-grocery-mark" />
          <h2>{title}</h2>
          <span className="sa-grocery-head-staff" title="Who works here">
            <StackAcresPixelIcon name="workers" /> {state.staff.length}
          </span>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-tabs" role="tablist" aria-label={`The ${state.shift.venue ?? "restaurant"}'s desk`}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={clsx("sa-store-tab", tab === id && "sa-store-tab-active")} onClick={() => onTab(id)}>
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div key={tab} className="sa-store-panel" role="tabpanel">
          {tab === "till" && <TillTab {...props} />}
          {tab === "menu" && <MenuTab {...props} />}
          {tab === "fridge" && <FridgeTab {...props} />}
          {tab === "staff" && <StaffTab {...props} />}
          {tab === "hiring" && <HiringTab {...props} />}
        </div>
      </section>
    </div>
  );
}
