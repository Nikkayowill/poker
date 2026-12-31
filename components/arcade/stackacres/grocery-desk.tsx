"use client";

import { layoutCapacity } from "@/lib/stackacres/grocery-layout";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import clsx from "clsx";
import { Coins, Store, UserPlus, Users, X, type LucideIcon } from "lucide-react";
import { STACKACRES_CATALOGUE, STACKACRES_CROPS, type StackAcresCrop } from "@/lib/stackacres/catalogue";
import { regions, type Region } from "@/lib/stackacres/regional";
import { offer } from "@/lib/stackacres/regional-supply";
import { untilNextExchangeDay } from "@/lib/stackacres/exchange";
import { serverNow } from "@/lib/stackacres/server-clock";
import type { OrderIntent, Reorder } from "@/lib/stackacres/grocery-orders";
import type { Action } from "@/lib/stackacres/farm-actions";
import { hasOrders, hireEffect, noPostFor, type GroceryView } from "@/lib/stackacres/grocery";
import { JOB_LABELS, hiringFee, hourlyWage, ratings, traitNotes } from "@/lib/stackacres/grocery-crew";
import { GROCERY_ECONOMY, HOLD_UP_ADVICE, groceryStockQuantity, groceryStockRetailValue, hourEstimate, type GroceryStockBin, readTill, settleTill, type HoldUp } from "@/lib/stackacres/grocery-economy";
import { groceryStockBin, GROCERY_STOCK_BINS } from "@/lib/stackacres/grocery-economy";
import { aboutHours, produceWanted, stockHours } from "@/lib/stackacres/grocery-forecast";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemLabel, machineItemSellPrice, type MachineItemId } from "@/lib/stackacres/machine-items";
import { bareProducePerHour, binBlock, sellTimeLine, serviceNow } from "@/lib/stackacres/grocery-lines";
import { MARKET_PRICE, goldLabel, loanTerms, tillShareLabel } from "@/lib/stackacres/market-deal";
import { storePerson, type StorePerson } from "@/lib/stackacres-td/store-cast";
import { StaffPortrait } from "./grocery-art";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import type { FarmActionResult } from "./farm-action-result";
import { useEscape } from "./use-escape";
import { useGoneSince } from "./use-gone-since";
import { marketSeen } from "@/lib/stackacres/stock-gone";
import { wholeNumber } from "@/lib/stackacres/maths";

export type DeskTab = "till" | "stock" | "staff" | "hiring";

const TABS: readonly { id: DeskTab; label: string; icon: LucideIcon }[] = [
  { id: "till", label: "Till", icon: Coins },
  { id: "stock", label: "Stock", icon: Store },
  { id: "staff", label: "Staff", icon: Users },
  { id: "hiring", label: "Hiring", icon: UserPlus },
];

interface GroceryDeskProps {
  grocery: GroceryView;
  tab: DeskTab;
  onTab: (tab: DeskTab) => void;
  focus: string | null;
  gold: number;
  inventory: StackAcresInventory;
  unlimitedGold: boolean;
  act: (action: Action) => Promise<FarmActionResult>;
  serverNowMs: () => number;
  onArrange: () => void;
  onClose: () => void;
  /** Which farm this is, so what it sold is remembered for each. */
  saveRef: RefObject<string>;
  /** What a good does for the open town order. */
  orderFor: (item: MachineItemId) => string | null;
}

export const firstName = (person: StorePerson) => person.label.split(",")[0];
const gold = wholeNumber;

function Stars({ count, label }: { count: number; label: string }) {
  return (
    <span className="sa-grocery-stars" aria-label={`${label}: ${count} of 5`} title={label}>
      <span className="sa-grocery-stars-label">{label}</span>
      <span className="sa-grocery-stars-row" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={clsx("sa-grocery-star", i < count && "is-on")} />
        ))}
      </span>
    </span>
  );
}

export function PersonFacts({ person }: { person: StorePerson }) {
  return (
    <>
      <div className="sa-grocery-ratings">
        {ratings(person.profile).map((rating) => (
          <Stars key={rating.label} count={rating.stars} label={rating.label} />
        ))}
      </div>
      {person.profile.traits.length > 0 && (
        <ul className="sa-grocery-traits">
          {traitNotes(person.profile).map((note) => (
            <li key={note.trait} className={clsx("sa-grocery-trait", note.good ? "is-good" : "is-bad")}>
              <strong>{note.label}</strong> {note.blurb}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function useTill(grocery: GroceryView, serverNowMs: () => number) {
  const [now, setNow] = useState(serverNowMs);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(serverNowMs()), 1000);
    return () => window.clearInterval(timer);
  }, [serverNowMs]);
  const instant = new Date(now);
  // The saved stock is as old as the last change to the shop, so what has sold since comes off here.
  const { till, stock } = settleTill(grocery.till, grocery.stock, grocery.rates, instant);
  const reading = readTill(till, grocery.rates, instant);
  return { ...reading, now, stock, hoursOpen: Math.max(0, Date.parse(reading.fullAt) - now) / 3_600_000 };
}

function TillTab({
  grocery,
  sold,
  act,
  serverNowMs,
  walletGold,
  unlimitedGold,
  onHire,
  onStock,
  onArrange,
}: {
  grocery: GroceryView;
  sold: string | null;
  act: GroceryDeskProps["act"];
  serverNowMs: () => number;
  walletGold: number;
  unlimitedGold: boolean;
  onHire: () => void;
  onStock: () => void;
  onArrange: () => void;
}) {
  const till = useTill(grocery, serverNowMs);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; good: boolean } | null>(null);
  const { rates } = grocery;
  const opened = Date.parse(grocery.till.openedAt);
  const fullAt = Date.parse(till.fullAt);
  const filled = Math.min(1, Math.max(0, (till.now - opened) / (fullAt - opened)));
  const hoursLeft = Math.max(1, Math.round((fullAt - till.now) / 3_600_000));
  const canEmpty = till.pay > 0 || till.full;
  // The shop shuts when the till fills, so a till with ten minutes left has ten minutes of sales in it.
  const openHours = Math.min(1, Math.max(0, (fullAt - till.now) / 3_600_000));
  const nextHour = hourEstimate(till.stock, rates, till.full ? 1 : openHours);

  const empty = async () => {
    const guess = till.pay;
    setBusy(true);
    setSaid(null);
    const result = await act({ action: "grocery-collect" });
    setBusy(false);
    if (!result.ok) {
      setSaid({ text: result.message, good: false });
      return;
    }
    const pay = result.groceryPaid ?? guess;
    const toLoan = result.groceryToLoan ?? 0;
    const loanNote = toLoan > 0 ? ` ${gold(toLoan)} went to the loan.` : "";
    setSaid({
      text: pay > 0 ? `${gold(pay)} Gold went into your wallet.${loanNote}` : toLoan > 0 ? `${gold(toLoan)} went to the loan.` : "The wages took it all this time.",
      good: pay > 0 || toLoan > 0,
    });
  };

  const holdUp: HoldUp | null = rates.holdUp;
  const hireFix = holdUp === "hire-cashier" || holdUp === "hire-produce" || holdUp === "hire-stocker";
  const produceHours = till.full ? null : stockHours(till.stock, rates, till.hoursOpen).produce;
  const bare = produceHours === 0;
  const lost = Math.round(bareProducePerHour(till.stock, rates));
  const served = serviceNow(till.stock, rates);
  // The queue is real, but a hire only pays when there is something on the shelves for them to sell.
  const losingHire = useMemo(() => {
    const job = holdUp === "hire-cashier" ? "cashier" : holdUp === "hire-produce" ? "produce" : holdUp === "hire-stocker" ? "stocker" : null;
    const fits = grocery.applicants.flatMap((name) => storePerson(name) ?? []).filter((person) => person.job === job);
    return job && fits.length > 0 && fits.every((person) => hireEffect(person, grocery, new Date(serverNowMs())) < 0) ? JOB_LABELS[job].one.toLowerCase() : null;
  }, [grocery, holdUp, serverNowMs]);
  const coming = grocery.supply?.pending.length ? " An order is on its way." : "";
  const lostLine = lost > 0 ? `, so about ${lost} ${lost === 1 ? "sale" : "sales"} a real hour are lost` : ", so nobody can buy fruit and veg";
  // A full till outranks all of it: nothing sells, whoever is hired or whatever is delivered.
  // Orders are paid from the till, so an owner with bare islands has to order before emptying it.
  const orderFirst = till.full && till.pay > 0 && lost > 0;
  const advice = orderFirst ? "The till is full and the produce islands are bare. Orders are paid from the till, so place any you want before you empty it."
    : till.full ? "Nothing is selling. Empty the till below to open again."
    : bare ? `The produce islands are bare${lostLine}. Send fruit and veg from the farm, or order some.${coming}`
    : losingHire ? `Shoppers are waiting, but with so little for a ${losingHire} to sell, the wage costs more than they bring in. Stock up first.`
    : holdUp === "add-produce" && layoutCapacity(grocery.layout).counters > 0 ? "The produce counter is as busy as it can get. Nothing more to add there."
    : holdUp ? HOLD_UP_ADVICE[holdUp]
    : produceHours !== null ? `The produce runs out in ${aboutHours(produceHours)}. The till has room for ${aboutHours(hoursLeft)} more.${coming}`
    : "Every shopper is getting what they came for. Add decor to bring more in.";
  const appealShare = rates.appealBonus / GROCERY_ECONOMY.appealMax;

  return (
    <div className="sa-grocery-till">
      {grocery.loanOwed > 0 && <LoanCard grocery={grocery} walletGold={walletGold} unlimitedGold={unlimitedGold} act={act} />}
      <section className={clsx("sa-grocery-card sa-grocery-advice", (till.full || bare || holdUp) && "is-hold")} aria-label="What to do next">
        <div className="sa-grocery-advice-text">
          <p className="sa-grocery-kicker">{till.full ? "The shop is shut" : bare || holdUp ? "What's holding the shop back" : produceHours !== null ? "Before you go" : "Running smoothly"}</p>
          <p>{advice}</p>
          {holdUp && !bare && produceHours !== null && (
            <p className="sa-grocery-note is-warn">The produce runs out in {aboutHours(produceHours)}.{coming}</p>
          )}
        {rates.idle.length > 0 && (
          <p className="sa-grocery-note is-warn">
            {rates.idle.map((name) => firstName(storePerson(name)!)).join(" and ")} {rates.idle.length === 1 ? "has" : "have"} no post to work
            but {rates.idle.length === 1 ? "is" : "are"} still paid.
          </p>
        )}
        </div>
        <div className="sa-grocery-advice-keys">
          {(orderFirst || bare || (holdUp === null && produceHours !== null)) && (
            <button type="button" className="sa-cta" onClick={onStock}>Stock the shelves</button>
          )}
          {!till.full && !bare && (holdUp === null ? produceHours === null : !hireFix) && (
            <button type="button" className="sa-cta" onClick={onArrange}>
              Arrange the shop
            </button>
          )}
          {!till.full && !bare && hireFix && (
            <button type="button" className="sa-cta" onClick={losingHire ? onStock : onHire}>
              {losingHire ? "Stock the shelves" : "See who\u2019s hiring"}
            </button>
          )}
        </div>
      </section>

      <section className="sa-grocery-card sa-grocery-till-card" aria-label="The till">
        <p className="sa-grocery-kicker">In the till</p>
        <p className="sa-grocery-till-amount">
          <StackAcresPixelIcon name="coin" />
          <strong>{gold(till.pay)}</strong>
        </p>
        <p className="sa-grocery-till-split">
          Takings {gold(till.takings)} <span aria-hidden="true">·</span> Wages {gold(till.wages)}
        </p>
        {sold && <p className="sa-grocery-note">Sold since you last looked: {sold}.</p>}
        <div className="sa-grocery-bar" role="progressbar" aria-label="How full the till is" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(filled * 100)}>
          <span style={{ width: `${filled * 100}%` }} />
        </div>
        <p className={clsx("sa-grocery-note", till.full && "is-warn")}>
          {till.full
            ? "The till is full, so the shop has shut. Empty it to open again."
            : `It holds 24 hours of takings. Full in about ${hoursLeft} real ${hoursLeft === 1 ? "hour" : "hours"}.`}
        </p>
        <button type="button" className="sa-cta sa-grocery-empty" disabled={!canEmpty || busy} onClick={empty}>
          {busy ? "Emptying…" : "Empty the till"}
        </button>
        {said && (
          <p className={clsx("sa-grocery-said", said.good ? "is-good" : "is-bad")} role="status">
            {said.text}
          </p>
        )}
      </section>

      <section className="sa-grocery-card" aria-label="Next hour">
        <p className="sa-grocery-kicker">
          {till.full ? "First real hour after you empty it" : openHours < 1 ? "Until the till fills" : "Next real hour"} with what&apos;s on the shelves
        </p>
        <dl className="sa-grocery-hourly">
          <div>
            <dt>Takings</dt>
            <dd>+{gold(nextHour.takings)}</dd>
          </div>
          <div>
            <dt>Wages</dt>
            <dd>−{gold(nextHour.wages)}</dd>
          </div>
          <div className={nextHour.net >= 0 ? "is-good" : "is-bad"}>
            <dt>Before orders</dt>
            <dd>
              {nextHour.net >= 0 ? "+" : "−"}
              {gold(Math.abs(nextHour.net))}
            </dd>
          </div>
        </dl>
        {nextHour.net < 0 && <p className="sa-grocery-note is-warn">The staff cost more than the shop sells. The till won&apos;t pay out until that changes.</p>}
      </section>

      <section className="sa-grocery-card" aria-label="How the shop is doing">
        <p className="sa-grocery-kicker">How the shop is doing</p>
        <div className="sa-grocery-meter">
          <span>Service</span>
          <div className="sa-grocery-bar" aria-hidden="true">
            <span style={{ width: `${served * 100}%` }} />
          </div>
          <strong>{Math.round(served * 100)}%</strong>
        </div>
        <p className="sa-grocery-note">With every counter stocked, how much of what shoppers come in for they get.</p>
        <div className="sa-grocery-meter">
          <span>Appeal</span>
          <div className="sa-grocery-bar is-appeal" aria-hidden="true">
            <span style={{ width: `${appealShare * 100}%` }} />
          </div>
          <strong>+{Math.round(rates.appealBonus * 100)}%</strong>
        </div>
        <p className="sa-grocery-note">Decor brings in more shoppers, up to +{Math.round(GROCERY_ECONOMY.appealMax * 100)}%.</p>
      </section>

      <p className="sa-grocery-foot">Collected so far: {gold(grocery.collected)} Gold</p>
    </div>
  );
}

function SupplierOrders({ grocery, act, serverNowMs }: Pick<GroceryDeskProps, "grocery" | "act" | "serverNowMs">) {
  const [crop, setCrop] = useState<StackAcresCrop>("corn");
  const [region, setRegion] = useState<Region>("valley");
  const [count, setCount] = useState(1);
  const [automatic, setAutomatic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const { supply, day, version } = grocery;
  const till = useTill(grocery, serverNowMs);
  const quote = offer(grocery.supplierProfile, crop, region, day);
  const quantity = Math.min(count, quote.quantity);
  const total = quantity * quote.wholesale + quote.freight;
  const retail = machineItemSellPrice(crop) * quantity * GROCERY_ECONOMY.retailMultiplier;
  const pending = supply?.pending.some(line => line.crop === crop);
  const staffed = grocery.rates.stockCapacityPerHour.produce > 0;

  async function submit(mode: OrderIntent["mode"], line: Reorder) {
    setBusy(true);
    try {
      const result = await act({ action: "grocery-order", ...line, mode, day, version });
      setNote(result.ok ? (mode === "stop" ? "Reordering stopped. Paid deliveries will still arrive." : "Order placed.") : result.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sa-grocery-card sa-order-card" aria-label="Regional orders">
      <p className="sa-grocery-kicker">Regional orders · {till.pay} G available after wages</p>
      <div className="sa-supplier-fields">
        <label>Produce<select value={crop} onChange={e => setCrop(e.target.value as StackAcresCrop)}>
          {STACKACRES_CROPS.map(id => <option key={id} value={id}>{STACKACRES_CATALOGUE[id].label} · {till.stock[id] ?? 0} in backroom</option>)}
        </select></label>
        <label>Supplier<select value={region} onChange={e => setRegion(e.target.value as Region)}>
          {(Object.keys(regions) as Region[]).map(id => <option key={id} value={id}>{regions[id].name}</option>)}
        </select></label>
        <label>Units<select value={quantity} onChange={e => setCount(Number(e.target.value))}>
          {Array.from({ length: quote.quantity }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select></label>
      </div>
      <p className="sa-grocery-note">{quote.condition} · {quote.quantity} available · Arrives at 6 AM {quote.arrival === day + 1 ? "tomorrow" : "in two days due to road delays"}</p>
      <p className="sa-grocery-note">{quote.wholesale} G each + {quote.freight} G freight · Retail {retail} G · Margin {retail - total} G before wages</p>
      <label className="sa-grocery-note"><input type="checkbox" checked={automatic} onChange={e => setAutomatic(e.target.checked)} /> Reorder when empty at that day&apos;s price, if the supplier has all {quantity} and the till can cover it</label>
      <button type="button" className="sa-cta" disabled={busy || pending || !staffed || till.pay < total}
        onClick={() => void submit(automatic ? "auto" : "once", { crop, region, quantity })}>
        {pending ? "On the way" : !staffed ? "Staff a produce island" : till.pay < total ? `Costs ${gold(total)} G, till has ${gold(till.pay)} G` : "Order for " + total + " G"}
      </button>
      {supply?.pending.map(line => <p key={line.crop} className="sa-grocery-note">
        {line.quantity} × {STACKACRES_CATALOGUE[line.crop].label} · {regions[line.region].name} · {line.cost} G paid · Due in {line.arrival - day}d
      </p>)}
      {supply?.automatic.map(rule => <button key={rule.crop} type="button" className="sa-cta" disabled={busy} onClick={() => void submit("stop", rule)}>
        Stop reordering {rule.quantity} × {STACKACRES_CATALOGUE[rule.crop].label} from {regions[rule.region].name}
      </button>)}
      {supply && <p className="sa-grocery-note">Total purchases and freight · {supply.spent} G</p>}
      {note && <p role="status" className="sa-grocery-note">{note}</p>}
    </section>
  );
}

const ALL = Number.MAX_SAFE_INTEGER;

function StockTab({ grocery, inventory, act, serverNowMs, orderFor }: Pick<GroceryDeskProps, "orderFor" | "grocery" | "inventory" | "act" | "serverNowMs">) {
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [each, setEach] = useState(10);
  const till = useTill(grocery, serverNowMs);
  const lasts = stockHours(till.stock, grocery.rates, till.hoursOpen);
  const wanted = till.full || grocery.rates.stockCapacityPerHour.produce <= 0 ? 0 : produceWanted(till.stock, grocery.rates, till.hoursOpen);
  const held = (Object.keys(inventory) as MachineItemId[]).filter((item) => groceryStockBin(item) && inventoryQuantity(inventory, item) > 0);
  const deposit = async (item: MachineItemId, quantity: number) => {
    setBusy(item);
    setSaid(null);
    const result = await act({ action: "grocery-deposit", item, quantity });
    setBusy(null);
    // A refusal is already said by the farm's own banner.
    if (result.ok) setSaid(`${machineItemLabel(item, quantity)} went to the backroom.`);
  };
  return (
    <div className="sa-grocery-till is-stock">
      <section className="sa-grocery-card" aria-label="Deliver farm goods">
        <p className="sa-grocery-kicker">Deliver from the farm</p>
        {till.full && <p className="sa-grocery-note is-warn">The till is full, so the shop is shut. Nothing here sells until you empty it.</p>}
        <p className="sa-grocery-note">Delivered goods are for the Market to sell. They don&apos;t come back to the farm.</p>
        {held.length > 0 && (
          <div className="sa-restaurant-picks" role="group" aria-label="How many to deliver">
            {[1, 10, 50, ALL].map((amount) => (
              <button key={amount} type="button" className={clsx("sa-restaurant-pick", amount === each && "is-on")} aria-pressed={amount === each} onClick={() => setEach(amount)}>
                {amount === ALL ? "All" : amount}
              </button>
            ))}
          </div>
        )}
        {said && <p className="sa-grocery-said is-good" role="status">{said}</p>}
        {held.length === 0 ? <p className="sa-grocery-note">Nothing eligible is waiting on the farm shelf.</p> : <div className="sa-stock-cards">
          {held.map((item) => {
            const have = inventoryQuantity(inventory, item);
            const quantity = Math.min(each, have);
            const bin = groceryStockBin(item)!;
            const blocked = binBlock(bin, grocery);
            const pace = sellTimeLine(item, quantity, till.stock, grocery.rates);
            const order = orderFor(item);
            return <div className="sa-stock-card" key={item}><h3>{machineItemLabel(item, have)}</h3><p className="sa-grocery-note">On the farm. {gold(till.stock[item] ?? 0)} already in the backroom.</p><p className="sa-stock-yield">{quantity.toLocaleString()} for {(quantity * machineItemSellPrice(item) * GROCERY_ECONOMY.retailMultiplier).toLocaleString()} Gold retail value</p>{blocked ? <p className="sa-grocery-note is-warn">{blocked}</p> : !till.full && pace && <p className="sa-grocery-note">{pace}</p>}{order && <p className="sa-grocery-note is-warn">{order}</p>}<button type="button" className="sa-cta" disabled={busy !== null} onClick={() => void deposit(item, quantity)}>{busy === item ? "Delivering…" : `Deliver ${quantity}`}</button></div>;
          })}
        </div>}
      </section>
      <section className="sa-grocery-card" aria-label="Backroom stock">
        <p className="sa-grocery-kicker">Backroom stock</p>
        <p className="sa-grocery-note">Goods sell at {GROCERY_ECONOMY.retailMultiplier}× base value. Fresh sales stop when produce runs out. Packaged staples keep earning.</p>
        <div className="sa-stock-cards">
          {GROCERY_STOCK_BINS.map((bin) => {
            const units = groceryStockQuantity(till.stock, bin);
            const warning = units > 0 ? binBlock(bin, grocery) : null;
            return <div key={bin} className="sa-stock-card"><h3>{bin.replace("-", " ")}</h3><p className="sa-stock-yield">{units.toLocaleString()} units</p>
              {!till.full && lasts[bin] !== null && (units > 0 || bin === "produce") && (
                <p className="sa-grocery-note">{units > 0 ? `Sells out in ${aboutHours(lasts[bin])}` : "The counter is bare."}</p>
              )}
              {bin === "produce" && wanted > 0 && <p className="sa-grocery-note">{wanted.toLocaleString()} more would sell before the till is full.</p>}{warning && <p className="sa-grocery-note is-warn">{warning}</p>}</div>;
          })}
        </div>
        <p className="sa-grocery-till-amount"><strong>{groceryStockRetailValue(till.stock).toLocaleString()} Gold estimated retail value</strong></p>
      </section>
      <SupplierOrders grocery={grocery} act={act} serverNowMs={serverNowMs} />
    </div>
  );
}

function StaffTab({ grocery, focus, act }: { grocery: GroceryView; focus: string | null; act: GroceryDeskProps["act"] }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ name: string; text: string } | null>(null);
  const focusRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focus]);
  const idle = new Set(grocery.rates.idle);

  const letGo = async (name: string) => {
    setBusy(name);
    setRefused(null);
    const result = await act({ action: "grocery-fire", name });
    setBusy(null);
    setAsking(null);
    if (!result.ok) setRefused({ name, text: result.message });
  };

  return (
    <div>
      <p className="sa-grocery-intro">
        {grocery.staff.length} {grocery.staff.length === 1 ? "person works" : "people work"} here. Wages come to{" "}
        <strong>{gold(grocery.rates.wagesPerHour)} Gold a real hour</strong>, paid from the till.
      </p>
      {grocery.staff.length === 0 && <p className="sa-grocery-note is-warn">Nobody works here, so nothing sells. Hire someone from the board.</p>}
      <ul className="sa-grocery-people">
        {grocery.staff.map((name) => {
          const person = storePerson(name);
          if (!person) return null;
          const first = firstName(person);
          return (
            <li key={name} ref={name === focus ? focusRef : undefined} className={clsx("sa-grocery-person", name === focus && "is-focus")}>
              <StaffPortrait name={name} />
              <div className="sa-grocery-person-about">
                <h3>{first}</h3>
                <p className="sa-grocery-job">{JOB_LABELS[person.job].one}</p>
                {idle.has(name) && <p className="sa-grocery-note is-warn">No post to work. Add a {person.job === "cashier" ? "checkout lane" : "produce island"}.</p>}
                <PersonFacts person={person} />
                <p className="sa-grocery-wage">Wage {hourlyWage(person)} Gold a real hour</p>
                {refused?.name === name && <p className="sa-grocery-said is-bad">{refused.text}</p>}
              </div>
              <div className="sa-grocery-person-keys">
                {asking === name ? (
                  <>
                    <button type="button" className="sa-cta is-danger" disabled={busy === name} onClick={() => void letGo(name)}>
                      {busy === name ? "…" : `Let ${first} go`}
                    </button>
                    <button type="button" className="sa-sheet-close" onClick={() => setAsking(null)}>
                      Keep
                    </button>
                    <p className="sa-grocery-note">Hiring {first} again costs {gold(hiringFee(person))} Gold.</p>
                  </>
                ) : (
                  <button type="button" className="sa-sheet-close" onClick={() => setAsking(name)}>
                    Let go
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HiringTab({ grocery, walletGold, unlimitedGold, act, serverNowMs }: { grocery: GroceryView; walletGold: number; unlimitedGold: boolean } & Pick<GroceryDeskProps, "act" | "serverNowMs">) {
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ name: string; text: string } | null>(null);
  const applicants = useMemo(() => grocery.applicants.map((name) => storePerson(name)).filter((p): p is StorePerson => !!p), [grocery.applicants]);
  const effects = useMemo(() => new Map(applicants.map((person) => [person.name, hireEffect(person, grocery, new Date(serverNowMs()))])), [applicants, grocery, serverNowMs]);

  const hire = async (person: StorePerson) => {
    setBusy(person.name);
    setRefused(null);
    const result = await act({ action: "grocery-hire", name: person.name });
    setBusy(null);
    if (!result.ok) setRefused({ name: person.name, text: result.message });
  };

  return (
    <div>
      <p className="sa-grocery-intro">Townsfolk looking for work today. New faces turn up in {untilNextExchangeDay(new Date(serverNow()))}.</p>
      {applicants.length === 0 && <p className="sa-grocery-note">Nobody else is looking for work right now.</p>}
      <ul className="sa-grocery-applicants">
        {applicants.map((person) => {
          const first = firstName(person);
          const fee = hiringFee(person);
          const noPost = noPostFor(person, grocery);
          const adds = effects.get(person.name) ?? 0;
          const short = !unlimitedGold && walletGold < fee ? fee - walletGold : 0;
          return (
            <li key={person.name} className="sa-grocery-applicant">
              <div className="sa-grocery-applicant-head">
                <StaffPortrait name={person.name} />
                <div>
                  <h3>{first}</h3>
                  <p className="sa-grocery-job">{JOB_LABELS[person.job].one}</p>
                </div>
              </div>
              <p className="sa-grocery-does">{JOB_LABELS[person.job].does}</p>
              <PersonFacts person={person} />
              <dl className="sa-grocery-terms">
                <div>
                  <dt>To hire</dt>
                  <dd>
                    <StackAcresPixelIcon name="coin" />
                    {gold(fee)}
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
              {noPost ? <p className="sa-grocery-note is-warn">{noPost}</p> : (
                <p className={clsx("sa-grocery-note", adds < 0 && "is-warn")}>
                  With what&apos;s on the shelves{hasOrders(grocery.supply) ? " and on order" : " now"}, {adds < 0 ? "costs" : "adds"} about {gold(Math.abs(adds))} Gold a real day after wages.
                </p>
              )}
              {refused?.name === person.name && <p className="sa-grocery-said is-bad">{refused.text}</p>}
              <button type="button" className="sa-cta" disabled={noPost !== null || short > 0 || busy !== null} onClick={() => void hire(person)}>
                {busy === person.name ? "Hiring…" : short > 0 ? `Need ${gold(short)} more Gold` : `Hire ${first}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LoanCard({
  grocery,
  walletGold,
  unlimitedGold,
  act,
}: {
  grocery: GroceryView;
  walletGold: number;
  unlimitedGold: boolean;
  act: GroceryDeskProps["act"];
}) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; good: boolean } | null>(null);
  const owed = grocery.loanOwed;
  const pay = async (amount: number) => {
    setBusy(true);
    setSaid(null);
    const result = await act({ action: "market-pay-loan", amount });
    setBusy(false);
    setSaid(result.ok ? { text: "Paid toward the loan.", good: true } : { text: result.message, good: false });
  };
  const choices = [1_000, 10_000, owed].filter((amount, i, all) => amount <= owed && all.indexOf(amount) === i);
  return (
    <section className="sa-grocery-card sa-grocery-loan" aria-label="The loan">
      <p className="sa-grocery-kicker">Owed on the Market</p>
      <p className="sa-grocery-till-amount">
        <StackAcresPixelIcon name="coin" />
        <strong>{gold(owed)}</strong>
      </p>
      <p className="sa-grocery-note">{tillShareLabel()} of each till you empty goes to it. Pay more from your wallet whenever you like. The interest is already counted and never grows, so paying early doesn&apos;t lower it.</p>
      <div className="sa-grocery-loan-pay">
        {choices.map((amount) => (
          <button
            key={amount}
            type="button"
            className="sa-cta"
            disabled={busy || (!unlimitedGold && walletGold < Math.min(amount, owed))}
            onClick={() => void pay(amount)}
          >
            {amount === owed ? `Pay it all, ${gold(amount)}` : `Pay ${gold(amount)}`}
          </button>
        ))}
      </div>
      {said && <p className={clsx("sa-grocery-said", said.good ? "is-good" : "is-bad")}>{said.text}</p>}
    </section>
  );
}

export function GroceryDesk({ grocery, tab, onTab, focus, gold: walletGold, unlimitedGold, inventory, act, serverNowMs, onArrange, onClose, saveRef, orderFor }: GroceryDeskProps) {
  const [taking, setTaking] = useState(false);
  const readStock = useMemo(() => grocery.owned ? () => {
    const { stock } = settleTill(grocery.till, grocery.stock, grocery.rates, new Date(serverNowMs()));
    return marketSeen({ stock, supply: grocery.supply });
  } : null, [grocery, serverNowMs]);
  const sold = useGoneSince("market", saveRef, readStock);
  const [refused, setRefused] = useState<string | null>(null);
  const visitorHelp = !grocery.owned && tab === "stock";
  useEscape(onClose);

  const takeOver = async () => {
    setTaking(true);
    const result = await act({ action: "grocery-take-over" });
    setTaking(false);
    if (!result.ok) setRefused(result.message);
  };

  return (
    <div
      className="sa-store-scrim sa-grocery-scrim"
      role="dialog"
      aria-modal="true"
      aria-label={visitorHelp ? "Customer Service" : "The manager's desk"}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sa-store-card sa-grocery-desk">
        <header className="sa-store-head">
          <Store size={20} aria-hidden="true" className="sa-grocery-mark" />
          <h2>{visitorHelp ? "Customer Service" : "The Market"}</h2>
          {grocery.owned && (
            <span className="sa-grocery-head-staff" title="Who works here">
              <StackAcresPixelIcon name="workers" /> {grocery.staff.length}
            </span>
          )}
          <button type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        {!grocery.owned ? (
          <div className="sa-store-panel sa-grocery-unowned">
            {visitorHelp && (
              <p className="sa-grocery-intro">
                Looking for seeds? Head to the back wall, just right of the stockroom. The hiring board is to its left.
                You’ll find the manager’s desk past the carts on the right as you enter.
              </p>
            )}
            <p className="sa-grocery-intro">
              The Market isn&apos;t yours yet. Its owner stops by on two days a week, mid-morning to mid-afternoon. Bring him{" "}
              {goldLabel(MARKET_PRICE)}, or take a loan with nothing down and owe {goldLabel(loanTerms(0).owed)}.
            </p>
            {grocery.freeTakeOver && <p className="sa-grocery-note">In development you can take it over now, with the crew of four it comes with, to try running it.</p>}
            {refused && <p className="sa-grocery-said is-bad">{refused}</p>}
            {grocery.freeTakeOver && (
              <button type="button" className="sa-cta" disabled={taking} onClick={() => void takeOver()}>
                {taking ? "Taking over…" : "Take the store over (dev)"}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="sa-store-tabs" role="tablist" aria-label="The manager's desk">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={clsx("sa-store-tab", tab === id && "sa-store-tab-active")}
                  onClick={() => onTab(id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <div key={tab} className="sa-store-panel" role="tabpanel">
              {tab === "till" && (
                <TillTab grocery={grocery} sold={sold} act={act} serverNowMs={serverNowMs} walletGold={walletGold} unlimitedGold={unlimitedGold} onHire={() => onTab("hiring")} onStock={() => onTab("stock")} onArrange={onArrange} />
              )}
              {tab === "stock" && <StockTab orderFor={orderFor} grocery={grocery} inventory={inventory} act={act} serverNowMs={serverNowMs} />}
              {tab === "staff" && <StaffTab grocery={grocery} focus={focus} act={act} />}
              {tab === "hiring" && <HiringTab grocery={grocery} walletGold={walletGold} unlimitedGold={unlimitedGold} act={act} serverNowMs={serverNowMs} />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
