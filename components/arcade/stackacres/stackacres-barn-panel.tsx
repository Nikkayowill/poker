"use client";

import { GUARD_DOG_GOLD } from "@/lib/stackacres/guard-dog";
import { HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { useCallback, useMemo, useState, type SyntheticEvent } from "react";
import { Heart } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { STACKACRES_CATALOGUE, isLivestock, isMarketLivestock, marketAnimalPrice } from "@/lib/stackacres/catalogue";
import { herdAwayLine } from "@/lib/stackacres/herd-risk";
import { marketWeightOf, maxMarketWeight } from "@/lib/stackacres/sale-barn";
import {
  BARN_STATUS_LABELS,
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
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { KIND_WORDS, STAGE_WORDS, isKeptAnimal, stageOf, type HerdBook } from "@/lib/stackacres/bloodlines";
import { AnimalPage, Remembered, type AnimalPageProps } from "./animal-page";
import { StackAcresIcon } from "./stackacres-icon";

/** The canvas under every sheet listens for pointers of its own, so a tap on this panel must not reach it. */
function contain<E extends SyntheticEvent>(handler?: (event: E) => void) {
  return (event: E) => {
    event.stopPropagation();
    handler?.(event);
  };
}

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
        kindLabel: STACKACRES_CATALOGUE[unit.stock].label,
        temperLine: TEMPER_LINES[temperOf(unit.id)],
        status: barnStatusFor(animal, now, today),
        moodLabel: MOOD_LABELS[animalMoodFor(animal, today)],
        streak,
        bonus: care.careBonus,
        // What today's tend would be worth: the streak it lands on, not the one showing now.
        bonusIfTended: careYieldBonus(tended ? streak : streak + 1),
        canTend: !tended && unit.state !== "mucked",
        hungryAt: unit.hungryAt,
        awayLine: unit.away ? herdAwayLine(unitName(unit), unit.away, now.getTime()) : null,
        market: isMarketLivestock(unit.stock)
          ? (() => {
              const weight = marketWeightOf({ ...unit, stock: unit.stock });
              return {
                weight,
                maxWeight: maxMarketWeight(unit.stock),
                gold: marketAnimalPrice(unit.stock, weight),
                ready: unit.state === "ready",
                food: unit.stock === "hog" ? "corn" : "cattle feed",
              };
            })()
          : null,
      };
    })
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
}

function whenHungry(hungryAt: string | null, now: Date): string {
  if (!hungryAt) return "";
  const ms = Date.parse(hungryAt) - now.getTime();
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return "now";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `in ${Math.max(1, minutes)}m`;
  return `in ${Math.round(minutes / 60)}h`;
}

interface StackAcresBarnPanelProps extends Pick<AnimalPageProps, "growDay" | "gold" | "onName" | "onPair" | "onWelcome" | "onGoodbye"> {
  units: readonly StackAcresUnitSnapshot[];
  /** Names, ages and bloodlines. Null while there is no book, and then there are no pages to open. */
  book: HerdBook | null;
  now: Date;
  today: string;
  busy: boolean;
  hasBarn: boolean;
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
  onWelcome,
  onGoodbye,
  now,
  today,
  busy,
  hasBarn,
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
  const waiting = cards.filter((card) => card.canTend).length;
  const [openId, setOpenId] = useState<string | null>(null);
  const open = book ? units.find((unit) => unit.id === openId) : undefined;

  return (
    <div
      className="sa-sheet-scrim"
      role="presentation"
      onMouseDown={contain(onBackdropMouseDown)}
      onPointerDown={contain()}
      onPointerUp={contain()}
      onPointerMove={contain()}
      onTouchStart={contain()}
      onTouchMove={contain()}
      onClick={contain()}
      onWheel={contain()}
    >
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
            onName={onName} onPair={onPair} onWelcome={onWelcome} onGoodbye={(id) => { setOpenId(null); onGoodbye(id); }} onBack={() => setOpenId(null)}
          />
        ) : (<>
        <p className="sa-sheet-note">
          {cards.length === 0
            ? "The barn is empty. Hens, sheep, cows and pigs appear here after purchase."
            : waiting > 0
              ? `${waiting} of your ${cards.length} animals haven't had your time today.`
              : "Everyone has had your time today."}
        </p>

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
                </div>
                <div className="sa-barn-state">
                  <span className={`sa-barn-status is-${card.status}`}>
                    {card.market?.ready ? "Ready to sell" : BARN_STATUS_LABELS[card.status]}
                  </span>
                  <span className="sa-barn-mood">{card.moodLabel}</span>
                  {card.page && <span className={card.page.news ? "sa-barn-news" : "sa-barn-mood"}>{card.page.text}</span>}
                  {card.status !== "producing" && card.hungryAt && (
                    <span className="sa-barn-feed">
                      <StackAcresIcon name="ico-feed" size={12} /> {whenHungry(card.hungryAt, now)}
                    </span>
                  )}
                </div>
                <div className="sa-barn-care">
                  {card.streak > 0 && <span className="sa-barn-streak">{card.streak} day streak</span>}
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
                {card.awayLine && <p className="sa-barn-weight">{card.awayLine}</p>}
                {card.market && (
                  <p className="sa-barn-weight">
                    Weight {card.market.weight} of {card.market.maxWeight}.{" "}
                    {card.market.ready
                      ? `The sale barn pays ${card.market.gold.toLocaleString()} Gold.`
                      : `Feed it ${card.market.food} to put on weight.`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}

        {(onBuyCat || onBuyDog) && (
          <div className="sa-barn-pets">
            {onBuyCat && (
              <button type="button" className="sa-sheet-close" disabled={catPurchaseDisabled} onClick={contain(onBuyCat)}>
                Buy cat ({HOMESTEAD_CAT_GOLD.toLocaleString()} Gold)
              </button>
            )}
            {onBuyDog && (
              <button type="button" className="sa-sheet-close" onClick={contain(onBuyDog)}>
                Buy dog ({GUARD_DOG_GOLD.toLocaleString()} Gold)
              </button>
            )}
          </div>
        )}

        <p className="sa-sheet-note">
          {hasBarn
            ? "Your Bigger Barn keeps everyone comfortable, so they stay fed for longer."
            : "Build the Bigger Barn in the Workshop and they will stay fed for longer, with room for more."}
          {" Tending costs nothing. Come back every day and their produce improves, up to a point."}
          {book && " Tap a name to see its life and family."}
        </p>
        {book && <Remembered book={book} />}
        </>)}
      </section>
    </div>
  );
}
