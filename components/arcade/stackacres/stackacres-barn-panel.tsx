"use client";

import { untilNextExchangeDay } from "@/lib/stackacres/exchange";
import { GUARD_DOG_GOLD, GUARD_DOG_RANGE } from "@/lib/stackacres/guard-dog";
import { HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { useCallback, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { cantFeedLine, penLines, plainFeedLine } from "@/lib/stackacres/barn-sheet";
import { STACKACRES_CATALOGUE, isLivestock, isMarketLivestock, marketAnimalPrice } from "@/lib/stackacres/catalogue";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import { PEN_TILE_CAP, herdAwayLine } from "@/lib/stackacres/herd-risk";
import { penTrouble, penTroubleLine } from "@/lib/stackacres/pen-trouble";
import { marketWeightOf, maxMarketWeight } from "@/lib/stackacres/sale-barn";
import {
  BARN_STATUS_LABELS,
  CARE_BONUS_CAP,
  MOOD_LABELS,
  animalMoodFor,
  barnStatusFor,
  careYieldBonus,
  hasCaredToday,
  liveCareStreak,
  unitName,
  type BarnStatus,
} from "@/lib/stackacres/barn";
import { TEMPER_LINES, temperOf } from "@/lib/stackacres/herd-mind";
import { fullPen } from "@/lib/stackacres/pen-room";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { KIND_WORDS, STAGE_WORDS, isKeptAnimal, stageOf, type HerdBook } from "@/lib/stackacres/bloodlines";
import { BuyOnce } from "./shop-parts";
import { AnimalPage, type AnimalPageProps } from "./animal-page";
import { CoatsShown, Remembered, Ribbons } from "./herd-book-lists";
import { StackAcresIcon } from "./stackacres-icon";
import { SheetScrim, contain } from "./sheet-scrim";

const STATUS_ORDER: Readonly<Record<BarnStatus, number>> = {
  away: -1,
  hungry: 0,
  producing: 1,
  "needs-attention": 2,
  content: 3,
};

interface BarnAnimalCard {
  unitId: string;
  name: string;
  stock: StackAcresStock;
  kindLabel: string;
  /** What sort of animal it is to be around (lib/stackacres/herd-mind.ts). */
  temperLine: string;
  status: BarnStatus;
  moodLabel: string;
  streak: number;
  bonus: number;
  bonusIfTended: number;
  canTend: boolean;
  hungryAt: string | null;
  awayLine: string | null;
  market: { weight: number; maxWeight: number; gold: number; ready: boolean; food: string } | null;
  /** Growing up or at rest: it makes nothing and wants no feed. */
  idle: "young" | "resting" | null;
  rented: boolean;
}

export function barnCardsFor(
  units: readonly StackAcresUnitSnapshot[],
  now: Date,
  today: string,
): BarnAnimalCard[] {
  return units
    .filter((unit) => isLivestock(unit.stock) && unit.state !== "mucked")
    .map((unit) => {
      const care = {
        caredOn: unit.caredOn ?? null,
        careStreak: unit.careStreak ?? 0,
        careBonus: unit.careBonus ?? 0,
      };
      const animal = { state: unit.state, hungryAt: unit.hungryAt, care, away: unit.away };
      const tended = hasCaredToday(care, today);
      const streak = liveCareStreak(care, today);
      return {
        unitId: unit.id,
        name: unitName(unit),
        stock: unit.stock,
        kindLabel: STACKACRES_CATALOGUE[unit.stock].label,
        temperLine: TEMPER_LINES[temperOf(unit.id)],
        status: barnStatusFor(animal, now, today),
        moodLabel: MOOD_LABELS[animalMoodFor(animal, today)],
        streak,
        bonus: isMarketLivestock(unit.stock) ? 0 : care.careBonus,
        // What today's tend would be worth: the streak it lands on, not the one showing now.
        // One raised for sale is paid by weight, one growing up or resting has no batch to add to, and a batch only
        // holds so much.
        bonusIfTended: isMarketLivestock(unit.stock) || unit.life?.idle
          ? 0
          : Math.max(0, Math.min(careYieldBonus(tended ? streak : streak + 1), CARE_BONUS_CAP - care.careBonus)),
        canTend: !tended && unit.state !== "mucked",
        hungryAt: unit.hungryAt,
        idle: unit.life?.idle ?? null,
        // A hog or a steer is always bought to sell on, so "rented" says nothing of one.
        rented: !unit.permanent && !isMarketLivestock(unit.stock),
        awayLine: unit.away ? herdAwayLine(unitName(unit), unit.away, now.getTime()) : null,
        market: isMarketLivestock(unit.stock)
          ? (() => {
              const weight = marketWeightOf({ ...unit, stock: unit.stock });
              return {
                weight,
                maxWeight: maxMarketWeight(unit.stock),
                gold: marketAnimalPrice(unit.stock, weight),
                ready: unit.state === "ready",
                food: unit.stock === "hog" ? "corn or cattle feed" : "cattle feed",
              };
            })()
          : null,
      };
    })
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
}

const IDLE_LABELS = { young: "Growing up", resting: "Resting" } as const;

function whenHungry(hungryAt: string | null, now: Date): string {
  if (!hungryAt) return "";
  const ms = Date.parse(hungryAt) - now.getTime();
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return "now";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `in ${Math.max(1, minutes)}m`;
  return `in ${Math.round(minutes / 60)}h`;
}

interface StackAcresBarnPanelProps extends Pick<AnimalPageProps, "growDay" | "gold" | "onName" | "onPair" | "onVisitStud" | "onEnterFair" | "onWelcome" | "onGoodbye" | "onMakeRoom"> {
  units: readonly StackAcresUnitSnapshot[];
  /** Names, ages and bloodlines. Null while there is no book, and then there are no pages to open. */
  book: HerdBook | null;
  now: Date;
  today: string;
  busy: boolean;
  hasBarn: boolean;
  /** Bought servings, and the barn shelf, which holds the straw and the crops that feed. */
  feed: number;
  inventory: StackAcresInventory;
  /** Extra pen places bought, by kind. */
  capacity: Partial<Record<StackAcresStock, number>>;
  /** What could keep an animal in at night. */
  fences: ReadonlySet<string>;
  dogs: readonly GuardDog[];
  onTend: (unitId: string) => void;
  onBuyCat: (() => void) | null;
  onBuyDog: (() => void) | null;
  catPurchaseDisabled: boolean;
  /** Closes the sheet and starts moving the herd on foot (herd-round-up.tsx). Null with nobody out on this map. */
  onRoundUp: (() => void) | null;
  /** Closes the sheet and opens the herd bar to move animals around. Null when there is no herd out on the Homestead. */
  onMoveAnimals: (() => void) | null;
  onClose: () => void;
}

/** One with young still to be met takes them along if it leaves, so it is never the one to suggest sending away. */
function carrying(book: HerdBook, unitId: string): boolean {
  return book.animals.some((animal) => animal.unitId === unitId && animal.expecting !== null);
}

/** What the herd book has to say of it on its card, news first. */
function bookLine(book: HerdBook | null, unitId: string): { text: string; news: boolean } | null {
  const record = book?.animals.find((animal) => animal.unitId === unitId);
  if (!book || !record || !isKeptAnimal(record.stock)) return null;
  const { young } = KIND_WORDS[record.stock];
  if (record.expecting) {
    const left = record.expecting.dueOn - book.days;
    return left <= 0 ? { text: `A ${young} is here!`, news: true } : { text: `Expecting a ${young}, ${left} ${left === 1 ? "day" : "days"}`, news: false };
  }
  return { text: STAGE_WORDS[stageOf(record, book.days)], news: false };
}

export function StackAcresBarnPanel({
  units,
  book,
  growDay,
  gold,
  onName,
  onPair,
  onVisitStud,
  onEnterFair,
  onWelcome,
  onGoodbye,
  onMakeRoom,
  now,
  today,
  busy,
  hasBarn,
  capacity,
  feed,
  inventory,
  fences,
  dogs,
  onTend,
  onBuyCat,
  onBuyDog,
  catPurchaseDisabled,
  onRoundUp,
  onMoveAnimals,
  onClose,
}: StackAcresBarnPanelProps) {
  const close = useCallback(() => onClose(), [onClose]);
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(close, !busy);
  const live = useMemo(() => barnCardsFor(units, now, today), [units, now, today]);

  const [frozenOrder] = useState(() =>
    barnCardsFor(units, now, today).map((card) => card.unitId),
  );
  const cards = useMemo(() => {
    const rank = (unitId: string) => {
      const index = frozenOrder.indexOf(unitId);
      return index === -1 ? frozenOrder.length : index;
    };
    return [...live].sort((a, b) => rank(a.unitId) - rank(b.unitId)).map((card) => ({ ...card, page: bookLine(book, card.unitId) }));
  }, [live, frozenOrder, book]);
  const troubles = useMemo(() => {
    const lines = new Map<string, string>();
    for (const unit of units) {
      const trouble = penTrouble(unit, fences, units, dogs);
      if (trouble) lines.set(unit.id, penTroubleLine(trouble));
    }
    return lines;
  }, [units, fences, dogs]);
  const waiting = cards.filter((card) => card.canTend).length;
  const [openId, setOpenId] = useState<string | null>(null);
  const open = book ? units.find((unit) => unit.id === openId) : undefined;

  return (
    <SheetScrim onBackdropMouseDown={onBackdropMouseDown}>
      <section
        className="sa-sheet sa-barn"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-barn-title"
        onPointerDown={contain()}
        onPointerUp={contain()}
        onClick={contain()}
      >
        <header className="sa-sheet-head">
          <div>
            <p className="sa-clear-kicker">
              <Heart size={13} aria-hidden="true" /> The barn
            </p>
            <h2 id="sa-barn-title">Who lives here</h2>
          </div>
          <div className="sa-sheet-head-keys">
            {onRoundUp && (
              <button type="button" className="sa-sheet-close" onClick={contain(onRoundUp)}>
                Round up
              </button>
            )}
            {onMoveAnimals && (
              <button type="button" className="sa-sheet-close" onClick={contain(onMoveAnimals)}>
                Move animals
              </button>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              className="sa-sheet-close"
              onClick={contain(close)}
            >
              Done
            </button>
          </div>
        </header>

        {open && book ? (
          <AnimalPage
            key={open.id} unit={open} book={book} units={units} growDay={growDay} today={today} gold={gold} busy={busy}
            pen={isLivestock(open.stock) ? fullPen({
              stock: open.stock, units, extraSlots: capacity[open.stock] ?? 0, hasBarn, wood: inventory.wood ?? 0,
              restingNames: cards.filter((card) => card.stock === open.stock && card.idle === "resting" && !carrying(book, card.unitId)).map((card) => card.name),
            }) : null}
            onMakeRoom={onMakeRoom}
            onName={onName} onPair={onPair} onVisitStud={onVisitStud} onEnterFair={onEnterFair} onWelcome={onWelcome} onGoodbye={(id) => { setOpenId(null); onGoodbye(id); }} onBack={() => setOpenId(null)}
          />
        ) : (<>
        <p className="sa-sheet-note">
          {cards.length === 0
            ? "The barn is empty. Hens, sheep, cows and pigs appear here after purchase."
            : waiting > 0
              ? `${waiting} of your ${cards.length} animals haven't had your time today.`
              : `Everyone has had your time today. They'll want more in ${untilNextExchangeDay(new Date(now))}.`}
        </p>
        {cards.length > 0 && (
          <p className="sa-sheet-note">
            {feed} feed and {inventory.straw ?? 0} straw in the stores. {penLines(units, capacity, hasBarn).join(" · ")}.
          </p>
        )}

        {cards.length > 0 && (
          <ul className="sa-barn-list">
            {cards.map((card) => (
              <li key={card.unitId} className={`sa-barn-card is-${card.status}`}>
                <div className="sa-barn-who">
                  {book ? (
                    <button type="button" className="sa-barn-name" onClick={contain(() => setOpenId(card.unitId))}>{card.name}</button>
                  ) : <strong>{card.name}</strong>}
                  <span className="sa-barn-kind">{card.kindLabel}</span>
                  <span className="sa-barn-kind">{card.temperLine}</span>
                  {card.rented && <span className="sa-barn-kind">Rented</span>}
                </div>
                <div className="sa-barn-state">
                  <span className={`sa-barn-status is-${card.status}`}>
                    {card.market?.ready ? "Ready to sell" : card.idle ? IDLE_LABELS[card.idle] : BARN_STATUS_LABELS[card.status]}
                  </span>
                  <span className="sa-barn-mood">{card.moodLabel}</span>
                  {card.page && (card.page.news || !card.idle) && <span className={card.page.news ? "sa-barn-news" : "sa-barn-mood"}>{card.page.text}</span>}
                  {card.status !== "producing" && card.hungryAt && (
                    <span className="sa-barn-feed">
                      <StackAcresIcon name="ico-feed" size={12} /> {whenHungry(card.hungryAt, now)}
                    </span>
                  )}
                </div>
                <div className="sa-barn-care">
                  {card.streak > 0 && <span className="sa-barn-streak">{card.streak} real-day streak</span>}
                  {card.bonus > 0 && <span className="sa-barn-bonus">+{card.bonus} this batch</span>}
                  <button
                    type="button"
                    className="sa-barn-tend"
                    disabled={!card.canTend || busy}
                    onClick={contain(() => onTend(card.unitId))}
                  >
                    <Heart size={12} aria-hidden="true" />
                    {card.canTend
                      ? card.bonusIfTended > 0
                        ? `Tend (+${card.bonusIfTended})`
                        : "Tend"
                      : "Tended"}
                  </button>
                </div>
                <div className="sa-barn-weight">
                {card.awayLine && <p>{card.awayLine}</p>}
                {troubles.has(card.unitId) && <p>{troubles.get(card.unitId)}</p>}
                {card.status === "hungry" && cantFeedLine(card.stock, inventory, feed) && (
                  <p>{cantFeedLine(card.stock, inventory, feed)}</p>
                )}
                {card.market && (
                  <p>
                    Weight {card.market.weight} of {card.market.maxWeight}.{" "}
                    {card.market.ready
                      ? `The sale barn pays ${card.market.gold.toLocaleString()} Gold.`
                      : card.market.weight >= card.market.maxWeight
                        ? "It's as heavy as it will get."
                        : plainFeedLine(card.stock, inventory, feed) ?? `Feed it ${card.market.food} to put on weight.`}
                  </p>
                )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {(onBuyCat || onBuyDog) && (
          <div className="sa-barn-pets">
            {onBuyCat && (
              <div className="sa-barn-pet">
                <p className="sa-sheet-note">A cat is company. It wanders the yard and earns nothing.</p>
                {gold >= HOMESTEAD_CAT_GOLD ? (
                  <BuyOnce what="a cat" price={HOMESTEAD_CAT_GOLD} pending={catPurchaseDisabled} onBuy={onBuyCat} />
                ) : (
                  <button type="button" className="sa-cta" disabled>A cat costs {HOMESTEAD_CAT_GOLD.toLocaleString()} Gold</button>
                )}
              </div>
            )}
            {onBuyDog && (
              <div className="sa-barn-pet">
                <p className="sa-sheet-note">A dog keeps animals within {GUARD_DOG_RANGE} squares of it home at night, unless their pen is crowded. A pen wants two squares for each animal and holds up to {PEN_TILE_CAP}. You pay when you set it down.</p>
                <button type="button" className="sa-sheet-close" onClick={contain(onBuyDog)}>
                  Place a dog ({GUARD_DOG_GOLD.toLocaleString()} Gold)
                </button>
              </div>
            )}
          </div>
        )}

        <p className="sa-sheet-note">
          {hasBarn
            ? "Your Bigger Barn keeps hens, sheep and cows fed for longer."
            : "Build the Bigger Barn in the Workshop and hens, sheep and cows will stay fed for longer, with room for more of every animal."}
          {" Tending costs nothing. Come back every real day and hens, sheep and cows give more, up to a point."}
          {book && " Tap a name to see its life and family."}
        </p>
        {book && <Ribbons book={book} growDay={growDay} />}
        {book && <CoatsShown book={book} units={units} />}
        {book && <Remembered book={book} />}
        </>)}
      </section>
    </SheetScrim>
  );
}
