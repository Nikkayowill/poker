"use client";

import { useMemo, type SyntheticEvent } from "react";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import {
  STACKACRES_CATALOGUE,
  type SeedStock,
  type StackAcresCrop,
  type StackAcresStock,
} from "@/lib/stackacres/catalogue";
import {
  GREENHOUSE_ALLOWED_STOCK,
  GREENHOUSE_GROWTH_MULTIPLIER,
  GREENHOUSE_SLOT_CAP,
  greenhouseSlotLayouts,
} from "@/lib/stackacres/greenhouse";
import { SEED_SELLER_NAME, SEED_SELLER_WHERE } from "@/lib/stackacres/seed-seller";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";

export type GreenhouseSlotView =
  | { readonly kind: "empty" }
  | {
      readonly kind: "growing";
      readonly unitId: string;
      readonly stock: StackAcresStock;
      readonly progress: number;
      readonly thirsty: boolean;
    }
  | { readonly kind: "ready"; readonly unitId: string; readonly stock: StackAcresStock };

export function slotsFor(units: readonly StackAcresUnitSnapshot[]): GreenhouseSlotView[] {
  const housed = units.filter((unit) => unit.housedIn === "greenhouse" && unit.state !== "mucked");
  const layout = greenhouseSlotLayouts();
  return layout.map((_slot, index): GreenhouseSlotView => {
    const unit = housed[index];
    if (!unit) return { kind: "empty" };
    if (unit.state === "ready") return { kind: "ready", unitId: unit.id, stock: unit.stock };
    return {
      kind: "growing",
      unitId: unit.id,
      stock: unit.stock,
      progress: unit.progress ?? 0,
      thirsty: unit.state === "dry",
    };
  });
}

export const GREENHOUSE_FASTER_PERCENT = Math.round((1 - GREENHOUSE_GROWTH_MULTIPLIER) * 100);

export const GREENHOUSE_NO_SEED = `You're out of seed. ${SEED_SELLER_NAME} sells it at ${SEED_SELLER_WHERE}.`;

export const GREENHOUSE_CAN_EMPTY = "Your watering can is empty. Fill it at the well.";

export interface GreenhouseSeedChoice {
  readonly stock: StackAcresCrop;
  readonly held: number;
}

export function greenhouseSeedChoices(seedStock: SeedStock): GreenhouseSeedChoice[] {
  return GREENHOUSE_ALLOWED_STOCK.flatMap((stock) => {
    const held = seedStock[stock] ?? 0;
    return held > 0 ? [{ stock, held }] : [];
  });
}

export function greenhouseSowLabel(choice: GreenhouseSeedChoice): string {
  const seeds = choice.held === 1 ? "seed" : "seeds";
  return `Sow ${STACKACRES_CATALOGUE[choice.stock].label} (${choice.held.toLocaleString()} ${seeds})`;
}

export interface GreenhousePanelProps {
  units: readonly StackAcresUnitSnapshot[];
  seedStock: SeedStock;
  water: number;
  busy: boolean;
  onSow: (stock: StackAcresStock) => void;
  onWater: (unitId: string) => void;
  onCollect: (unitId: string) => void;
  onClose: () => void;
}

/** Stops a press from reaching the map underneath. */
function contain<E extends SyntheticEvent>(handler?: (event: E) => void) {
  return (event: E) => {
    event.stopPropagation();
    handler?.(event);
  };
}

function SlotCard({
  slot,
  sowing,
  choices,
  water,
  busy,
  onSow,
  onWater,
  onCollect,
}: {
  slot: GreenhouseSlotView;
  sowing: boolean;
  choices: readonly GreenhouseSeedChoice[];
  water: number;
  busy: boolean;
  onSow: (stock: StackAcresStock) => void;
  onWater: (unitId: string) => void;
  onCollect: (unitId: string) => void;
}) {
  if (slot.kind === "ready") {
    const def = STACKACRES_CATALOGUE[slot.stock];
    return (
      <li className="sa-checklist-item is-found">
        <span className="sa-checklist-item-name">{def.label}</span>
        <span className="sa-checklist-item-status">Ready</span>
        <button
          type="button"
          className="sa-cta"
          disabled={busy}
          onClick={contain(() => onCollect(slot.unitId))}
          onPointerDown={contain()}
        >
          Collect
        </button>
      </li>
    );
  }
  if (slot.kind === "growing") {
    const def = STACKACRES_CATALOGUE[slot.stock];
    return (
      <li className="sa-checklist-item is-found">
        <span className="sa-checklist-item-name">{def.label}</span>
        <span className="sa-checklist-item-status">
          {slot.thirsty ? "Needs water" : `${Math.round(slot.progress * 100)}% grown`}
        </span>
        {slot.thirsty && (
          <button
            type="button"
            className="sa-cta"
            disabled={water < 1}
            onClick={contain(() => onWater(slot.unitId))}
            onPointerDown={contain()}
          >
            Water
          </button>
        )}
      </li>
    );
  }
  return (
    <li className="sa-checklist-item is-unfound sa-greenhouse-empty-slot">
      <span className="sa-checklist-item-status">Empty bed</span>
      {sowing && choices.length === 0 && <span className="sa-greenhouse-empty-hint">{GREENHOUSE_NO_SEED}</span>}
      {sowing && choices.length > 0 && (
        <>
          <span className="sa-greenhouse-empty-hint">Choose a crop to grow here</span>
          {choices.map((choice) => (
            <button
              key={choice.stock}
              type="button"
              className="sa-cta sa-greenhouse-sow-btn"
              disabled={busy}
              onClick={contain(() => onSow(choice.stock))}
              onPointerDown={contain()}
            >
              {greenhouseSowLabel(choice)}
            </button>
          ))}
        </>
      )}
    </li>
  );
}

function GrowScreen({
  units,
  seedStock,
  water,
  busy,
  onSow,
  onWater,
  onCollect,
}: {
  units: readonly StackAcresUnitSnapshot[];
  seedStock: SeedStock;
  water: number;
  busy: boolean;
  onSow: (stock: StackAcresStock) => void;
  onWater: (unitId: string) => void;
  onCollect: (unitId: string) => void;
}) {
  const slots = useMemo(() => slotsFor(units), [units]);
  const choices = useMemo(() => greenhouseSeedChoices(seedStock), [seedStock]);
  const growing = slots.filter((slot) => slot.kind !== "empty").length;
  const nextEmpty = slots.findIndex((slot) => slot.kind === "empty");
  const thirsty = slots.some((slot) => slot.kind === "growing" && slot.thirsty);
  return (
    <>
      <p className="sa-checklist-intro">
        {growing} of {GREENHOUSE_SLOT_CAP} slots growing. Sealed from the weather outside, and
        {" "}
        {GREENHOUSE_FASTER_PERCENT}% faster than the open field.
      </p>
      {thirsty && water < 1 && <p className="sa-checklist-intro">{GREENHOUSE_CAN_EMPTY}</p>}
      <ul className="sa-checklist-items sa-greenhouse-slots">
        {slots.map((slot, index) => (
          <SlotCard
            key={index}
            slot={slot}
            sowing={index === nextEmpty}
            choices={choices}
            water={water}
            busy={busy}
            onSow={onSow}
            onWater={onWater}
            onCollect={onCollect}
          />
        ))}
      </ul>
    </>
  );
}

export function StackAcresGreenhousePanel({
  units,
  seedStock,
  water,
  busy,
  onSow,
  onWater,
  onCollect,
  onClose,
}: GreenhousePanelProps) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);

  return (
    <div className="profile-overlay" role="presentation" onMouseDown={contain(onBackdropMouseDown)}>
      <section
        className="profile-modal htp-modal sa-greenhouse-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-greenhouse-title"
        onMouseDown={contain()}
      >
        <header className="profile-modal-header">
          <div>
            <span>THE GREENHOUSE</span>
            <h2 id="sa-greenhouse-title">Under glass</h2>
          </div>
          <button ref={closeButtonRef} className="modal-close" onClick={contain(onClose)} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="htp-body">
          <GrowScreen
            units={units}
            seedStock={seedStock}
            water={water}
            busy={busy}
            onSow={onSow}
            onWater={onWater}
            onCollect={onCollect}
          />
        </div>
      </section>
    </div>
  );
}
