"use client";

import { useEffect, useRef, useState } from "react";
import { Coins, Sparkles } from "lucide-react";
import { GOLD_TICKER_DURATION_MS, goldTickerValue } from "@/lib/stackacres/juice";

const BURST_MOTES = 14;

export interface ContractPayoutProps {
  gold: number;
  influence: number;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface Mote {
  readonly id: number;
  readonly left: number;
  readonly drift: number;
  readonly rise: number;
  readonly delayMs: number;
  readonly durationMs: number;
}

function scatter(): readonly Mote[] {
  return Array.from({ length: BURST_MOTES }, (_unused, id) => ({
    id,
    left: 12 + Math.random() * 76,
    drift: (Math.random() - 0.5) * 46,
    rise: 54 + Math.random() * 46,
    delayMs: Math.round(Math.random() * 160),
    durationMs: 620 + Math.round(Math.random() * 320),
  }));
}

export function ContractPayout({ gold, influence }: ContractPayoutProps) {
  const [reduced] = useState(prefersReducedMotion);
  const [motes] = useState<readonly Mote[]>(() => (reduced ? [] : scatter()));
  const [shown, setShown] = useState(() => (reduced || gold <= 0 ? gold : 0));
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (reduced || gold <= 0) return;
    const started = performance.now();
    const step = (now: number) => {
      const t = (now - started) / GOLD_TICKER_DURATION_MS;
      setShown(goldTickerValue(gold, t));
      if (t >= 1) {
        frame.current = null;
        return;
      }
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);

    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [gold, reduced]);

  if (gold <= 0 && influence <= 0) return null;

  return (
    // Hidden from screen readers: the sheet already says it, and this number changes sixty times a second.
    <div className="sa-contract-payout" aria-hidden="true">
      <span className="sa-contract-payout-burst">
        {motes.map((mote) => (
          <span
            key={mote.id}
            className="sa-contract-mote"
            style={{
              left: `${mote.left}%`,
              animationDelay: `${mote.delayMs}ms`,
              animationDuration: `${mote.durationMs}ms`,
              ["--sa-mote-drift" as string]: `${mote.drift}px`,
              ["--sa-mote-rise" as string]: `${mote.rise}px`,
            }}
          />
        ))}
      </span>
      <span className="sa-contract-ticker">
        {gold > 0 && (
          <strong className="is-gold">
            <Coins size={16} aria-hidden="true" />+{shown.toLocaleString()}
          </strong>
        )}
        {influence > 0 && (
          <strong className="is-influence">
            <Sparkles size={14} aria-hidden="true" />+{influence.toLocaleString()}
          </strong>
        )}
      </span>
    </div>
  );
}
