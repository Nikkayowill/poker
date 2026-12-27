"use client";

import { GUARD_DOG_GOLD } from "@/lib/stackacres/guard-dog";
import { HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { useCallback, useMemo, useState, type SyntheticEvent } from "react";
import { Heart } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { STACKACRES_CATALOGUE, isLivestock, isMarketLivestock, marketAnimalPrice } from "@/lib/stackacres/catalogue";
import { marketWeightOf, maxMarketWeight } from "@/lib/stackacres/sale-barn";
import {
  BARN_STATUS_LABELS,
  MOOD_LABELS,
  animalMoodFor,
  animalNameFor,
  barnStatusFor,
  careYieldBonus,
  hasCaredToday,
  liveCareStreak,
  type BarnStatus,
} from "@/lib/stackacres/barn";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { StackAcresIcon } from "./stackacres-icon";

/** The canvas under every sheet listens for pointers of its own, so a tap on this panel must not reach it. */
function contain<E extends SyntheticEvent>(handler?: (event: E) => void) {
  return (event: E) => {
    event.stopPropagation();
    handler?.(event);
  };
}

const STATUS_ORDER: Readonly<Record<BarnStatus, number>> = {
  hungry: 0,
  producing: 1,
  "needs-attention": 2,
  content: 3,
};

export interface BarnAnimalCard {
  unitId: string;
  name: string;
  kindLabel: string;
  status: BarnStatus;
  moodLabel: string;
  streak: number;
  bonus: number;
  bonusIfTended: number;
  canTend: boolean;
  hungryAt: string | null;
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
      const animal = { state: unit.state, hungryAt: unit.hungryAt, care };
      const tended = hasCaredToday(care, today);
      const streak = liveCareStreak(care, today);
      return {
        unitId: unit.id,
        name: animalNameFor(unit.id, unit.stock),
        kindLabel: STACKACRES_CATALOGUE[unit.stock].label,
        status: barnStatusFor(animal, now, today),
        moodLabel: MOOD_LABELS[animalMoodFor(animal, today)],
        streak,
        bonus: care.careBonus,
        // What today's tend would be worth: the streak it lands on, not the one showing now.
        bonusIfTended: careYieldBonus(tended ? streak : streak + 1),
        canTend: !tended && unit.state !== "mucked",
        hungryAt: unit.hungryAt,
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

export interface StackAcresBarnPanelProps {
  units: readonly StackAcresUnitSnapshot[];
  now: Date;
  today: string;
  busy: boolean;
  hasBarn: boolean;
  onTend: (unitId: string) => void;
  onBuyCat: (() => void) | null;
  onBuyDog: (() => void) | null;
  catPurchaseDisabled: boolean;
  onMoveAnimals: (() => void) | null;
  onClose: () => void;
}

export function StackAcresBarnPanel({
  units,
  now,
  today,
  busy,
  hasBarn,
  onTend,
  onBuyCat,
  onBuyDog,
  catPurchaseDisabled,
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
    return [...live].sort((a, b) => rank(a.unitId) - rank(b.unitId));
  }, [live, frozenOrder]);
  const waiting = cards.filter((card) => card.canTend).length;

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
                  <strong>{card.name}</strong>
                  <span className="sa-barn-kind">{card.kindLabel}</span>
                </div>
                <div className="sa-barn-state">
                  <span className={`sa-barn-status is-${card.status}`}>
                    {card.market?.ready ? "Ready to sell" : BARN_STATUS_LABELS[card.status]}
                  </span>
                  <span className="sa-barn-mood">{card.moodLabel}</span>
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

        <p className="sa-sheet-note">
          {hasBarn
            ? "Your Barn keeps everyone comfortable, so they stay fed for longer."
            : "Build a Barn in the Workshop and they will stay fed for longer, with room for more."}
          {" Tending costs nothing. Come back every day and their produce improves, up to a point."}
        </p>
      </section>
    </div>
  );
}
