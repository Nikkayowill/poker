"use client";

import { useMemo } from "react";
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
import { effectiveGrowDays } from "@/lib/stackacres/crop-days";
import { cropDaysLeft, dayCount, type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { contain } from "./sheet-scrim";

type GreenhouseSlotView =
  | { readonly kind: "empty" }
  | {
      readonly kind: "growing";
      readonly unitId: string;
      readonly stock: StackAcresStock;
      readonly daysLeft: number;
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
      daysLeft: cropDaysLeft(unit),
      thirsty: unit.state === "dry",
    };
  });
}

export const GREENHOUSE_FASTER_PERCENT = Math.round((1 - GREENHOUSE_GROWTH_MULTIPLIER) * 100);

const GREENHOUSE_NO_SEED = `You're out of seed. ${SEED_SELLER_NAME} sells it at ${SEED_SELLER_WHERE}.`;

export const GREENHOUSE_CAN_EMPTY = "Your watering can is empty. Fill it at the well.";

interface GreenhouseSeedChoice {
  readonly stock: StackAcresCrop;
  readonly held: number;
}

export function greenhouseSeedChoices(seedStock: SeedStock): GreenhouseSeedChoice[] {
  return GREENHOUSE_ALLOWED_STOCK.flatMap((stock) => {
    const held = seedStock[stock] ?? 0;
    return held > 0 ? [{ stock, held }] : [];
  });
}

function seedLine(choice: GreenhouseSeedChoice): string {
  const days = dayCount(effectiveGrowDays(choice.stock, GREENHOUSE_GROWTH_MULTIPLIER));
  return `${days}, ${choice.held.toLocaleString()} ${choice.held === 1 ? "seed" : "seeds"}`;
}

/** What one tap could do for every bed at once. The can may not reach them all. */
export function greenhouseJobs(slots: readonly GreenhouseSlotView[], water: number): { ripe: string[]; thirsty: string[]; empty: number } {
  return {
    ripe: slots.flatMap((slot) => (slot.kind === "ready" ? [slot.unitId] : [])),
    thirsty: slots.flatMap((slot) => (slot.kind === "growing" && slot.thirsty ? [slot.unitId] : [])).slice(0, water),
    empty: slots.filter((slot) => slot.kind === "empty").length,
  };
}

export interface GreenhousePanelProps {
  units: readonly StackAcresUnitSnapshot[];
  seedStock: SeedStock;
  water: number;
  busy: boolean;
  onSow: (stock: StackAcresStock, beds: number) => void;
  onWater: (unitIds: string[]) => void;
  onCollect: (unitIds: string[]) => void;
  onClose: () => void;
}

function SlotCard({ slot, water, busy, onWater, onCollect }: { slot: Exclude<GreenhouseSlotView, { kind: "empty" }> } & Pick<GreenhousePanelProps, "water" | "busy" | "onWater" | "onCollect">) {
  const ready = slot.kind === "ready";
  return (
    <li className="sa-checklist-item is-found">
      <span className="sa-checklist-item-name">{STACKACRES_CATALOGUE[slot.stock].label}</span>
      <span className="sa-checklist-item-status">
        {ready ? "Ready" : slot.thirsty ? `Needs water. ${dayCount(slot.daysLeft)} to go` : `Ready in ${dayCount(slot.daysLeft)}`}
      </span>
      {ready && (
        <button type="button" className="sa-cta" disabled={busy} onClick={contain(() => onCollect([slot.unitId]))} onPointerDown={contain()}>
          Collect
        </button>
      )}
      {!ready && slot.thirsty && (
        <button type="button" className="sa-cta" disabled={water < 1} onClick={contain(() => onWater([slot.unitId]))} onPointerDown={contain()}>
          Water
        </button>
      )}
    </li>
  );
}

function SeedRow({ choice, empty, busy, onSow }: { choice: GreenhouseSeedChoice; empty: number } & Pick<GreenhousePanelProps, "busy" | "onSow">) {
  const fill = Math.min(choice.held, empty);
  const { label } = STACKACRES_CATALOGUE[choice.stock];
  const sow = (beds: number, text: string, name: string) => (
    <button type="button" className="sa-cta" aria-label={name} disabled={busy} onClick={contain(() => onSow(choice.stock, beds))} onPointerDown={contain()}>
      {text}
    </button>
  );
  return (
    <li>
      <span><strong>{label}</strong> {seedLine(choice)}</span>
      {sow(1, "Sow 1", `Sow 1 ${label}`)}
      {fill > 1 && sow(fill, `Sow ${fill}`, `Sow ${fill} ${label}`)}
    </li>
  );
}

function GrowScreen({ units, seedStock, water, busy, onSow, onWater, onCollect }: Omit<GreenhousePanelProps, "onClose">) {
  const slots = useMemo(() => slotsFor(units), [units]);
  const choices = useMemo(() => greenhouseSeedChoices(seedStock), [seedStock]);
  const { ripe, thirsty, empty } = greenhouseJobs(slots, water);
  const dry = slots.some((slot) => slot.kind === "growing" && slot.thirsty);
  return (
    <>
      <p className="sa-checklist-intro">
        {GREENHOUSE_SLOT_CAP - empty} of {GREENHOUSE_SLOT_CAP} beds planted. Sealed from the weather outside, and
        {" "}
        {GREENHOUSE_FASTER_PERCENT}% faster than the open field.
      </p>
      {dry && water < 1 && <p className="sa-checklist-intro">{GREENHOUSE_CAN_EMPTY}</p>}
      {(ripe.length > 1 || thirsty.length > 1) && (
        <div className="sa-greenhouse-all">
          {ripe.length > 1 && (
            <button type="button" className="sa-cta" disabled={busy} onClick={contain(() => onCollect(ripe))} onPointerDown={contain()}>
              Collect all {ripe.length}
            </button>
          )}
          {thirsty.length > 1 && (
            <button type="button" className="sa-cta" onClick={contain(() => onWater(thirsty))} onPointerDown={contain()}>
              Water {thirsty.length} beds
            </button>
          )}
        </div>
      )}
      {empty < GREENHOUSE_SLOT_CAP && (
        <ul className="sa-checklist-items sa-greenhouse-slots">
          {slots.map((slot) => slot.kind !== "empty" && (
            <SlotCard key={slot.unitId} slot={slot} water={water} busy={busy} onWater={onWater} onCollect={onCollect} />
          ))}
        </ul>
      )}
      {empty > 0 && (
        <section className="sa-greenhouse-sow">
          <h3>{empty === 1 ? "Sow the empty bed" : `Sow the ${empty} empty beds`}</h3>
          {choices.length === 0 ? <p>{GREENHOUSE_NO_SEED}</p> : (
            <ul>
              {choices.map((choice) => <SeedRow key={choice.stock} choice={choice} empty={empty} busy={busy} onSow={onSow} />)}
            </ul>
          )}
        </section>
      )}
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
