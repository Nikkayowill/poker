"use client";

import clsx from "clsx";
import { useEffect, useRef } from "react";
import type { StackAcresCrop } from "@/lib/stackacres/catalogue";
import type { PainterName } from "./stackacres-art";
import { plantingLine, plantingWarning, type PlantingOutlook } from "@/lib/stackacres/planting-outlook";
import { dayCount } from "@/lib/stackacres/units";
import { SEED_SELLER_NAME, SEED_SELLER_WHERE } from "@/lib/stackacres/seed-seller";
import { StackAcresIcon } from "./stackacres-icon";
import { useEscape } from "./use-escape";

export interface SeedWheelItem {
  stock: StackAcresCrop;
  label: string;
  icon: PainterName;
  qty: number;
  outlook: PlantingOutlook;
}

interface StackAcresSeedWheelProps {
  items: readonly SeedWheelItem[];
  picked: StackAcresCrop | null;
  onPick: (stock: StackAcresCrop) => void;
  onClose: () => void;
}

export function StackAcresSeedWheel({ items, picked, onPick, onClose }: StackAcresSeedWheelProps) {
  const firstRef = useRef<HTMLButtonElement | null>(null);
  const empty = items.length === 0;

  useEffect(() => {
    firstRef.current?.focus();
  }, []);
  useEscape(onClose);

  return (
    <div className="sa-seed-wheel" role="group" aria-label="Seeds">
      <button
        type="button"
        className="sa-gel-close"
        aria-label="Close"
        ref={empty ? firstRef : undefined}
        onClick={onClose}
      >
        ×
      </button>
      {empty ? (
        <div className="sa-gel-empty">
          <p>
            No seeds on hand. {SEED_SELLER_NAME} sells seed at {SEED_SELLER_WHERE}.
          </p>
        </div>
      ) : (
        <div className={clsx("sa-gel-scroll", { "is-scrollable": items.length > 3 })}>
          {items.map((item, index) => {
            const warning = plantingWarning(item.outlook);
            return (
            <button
              key={item.stock}
              ref={index === 0 ? firstRef : undefined}
              type="button"
              role="radio"
              aria-checked={picked === item.stock}
              aria-label={`${item.label}, ${item.qty} held. ${plantingLine(item.outlook)}`}
              title={plantingLine(item.outlook)}
              className={clsx("sa-gel-token", { "is-held": picked === item.stock, "is-spent": item.qty < 1 })}
              onClick={() => onPick(item.stock)}
            >
              <StackAcresIcon name={item.icon} size={24} variant="seed" />
              <span className="sa-gel-name">{item.label}</span>
              <span className="sa-gel-qty">×{item.qty}</span>
              <span className={clsx("sa-gel-days", { "is-poor": warning })}>{warning ? `${item.outlook.days}d ${warning}` : dayCount(item.outlook.days)}</span>
            </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
