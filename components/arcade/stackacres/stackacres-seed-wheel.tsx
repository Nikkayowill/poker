"use client";

import clsx from "clsx";
import { useEffect, useRef } from "react";
import type { StackAcresCrop } from "@/lib/stackacres/catalogue";
import type { PainterName } from "./stackacres-art";
import { SEED_SELLER_NAME, SEED_SELLER_WHERE } from "@/lib/stackacres/seed-seller";
import { StackAcresIcon } from "./stackacres-icon";

export interface SeedWheelItem {
  stock: StackAcresCrop;
  label: string;
  icon: PainterName;
  qty: number;
}

export interface StackAcresSeedWheelProps {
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
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
          {items.map((item, index) => (
            <button
              key={item.stock}
              ref={index === 0 ? firstRef : undefined}
              type="button"
              role="radio"
              aria-checked={picked === item.stock}
              className={clsx("sa-gel-token", { "is-held": picked === item.stock, "is-spent": item.qty < 1 })}
              onClick={() => onPick(item.stock)}
            >
              <StackAcresIcon name={item.icon} size={24} variant="seed" />
              <span className="sa-gel-name">{item.label}</span>
              <span className="sa-gel-qty">×{item.qty}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
