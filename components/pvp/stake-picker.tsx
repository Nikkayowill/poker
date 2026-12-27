"use client";

import clsx from "clsx";

export function StakePicker({
  ariaLabel,
  picks,
  value,
  min,
  max,
  onChange,
  leading,
}: {
  ariaLabel: string;
  picks: readonly number[];
  value: number;
  min: number;
  max?: number;
  onChange: (next: number) => void;
  leading?: { label: string; value: number };
}) {
  const ceiling = max ?? Number.POSITIVE_INFINITY;
  const offered = picks.filter((option) => option <= ceiling);

  return (
    <div className="duel-tiers" role="group" aria-label={ariaLabel}>
      {leading && (
        <button
          type="button"
          className={clsx("duel-tier", leading.value === value && "duel-tier-active")}
          onClick={() => onChange(leading.value)}
          aria-pressed={leading.value === value}
        >
          {leading.label}
        </button>
      )}
      {offered.map((option) => (
        <button
          key={option}
          type="button"
          className={clsx("duel-tier", option === value && "duel-tier-active")}
          onClick={() => onChange(option)}
          aria-pressed={option === value}
        >
          {option.toLocaleString()}
        </button>
      ))}
      <label className="duel-tier-custom">
        <span>Custom</span>
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={100}
          value={value}
          onChange={(event) => onChange(Math.max(0, Math.round(Number(event.target.value) || 0)))}
        />
      </label>
    </div>
  );
}
