"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import clsx from "clsx";
import { X } from "lucide-react";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { RAKE_CAP_BB, RAKE_MIN_POT_BB, RAKE_PERCENT } from "@/lib/game/rake";
import { CHEAPEST_TIER, STAKES_TIERS, TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import { TABLE_FORMATS, type TableFormat } from "./table-format";

export function BuyInModal({
  title,
  description,
  goldBalance,
  unlimitedGold,
  lockedTier,
  confirmLabel,
  pending,
  playerName,
  onPlayerNameChange,
  allowFormats = false,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  goldBalance: number;
  unlimitedGold: boolean;
  lockedTier?: StakesTier;
  confirmLabel: string;
  pending: boolean;
  playerName?: string;
  onPlayerNameChange?: (name: string) => void;
  allowFormats?: boolean;
  onClose: () => void;
  onConfirm: (tier: StakesTier, buyIn: number) => void;
}) {
  const router = useRouter();
  const [tier, setTier] = useState<StakesTier>(lockedTier ?? CHEAPEST_TIER);
  const [format, setFormat] = useState<TableFormat>("cash");
  const config = TIER_CONFIG[tier];
  const affordableMax = unlimitedGold ? config.maxBuyIn : Math.min(config.maxBuyIn, goldBalance);
  const [buyIn, setBuyIn] = useState(() => Math.max(config.minBuyIn, Math.min(affordableMax, config.maxBuyIn)));

  const selectTier = (next: StakesTier) => {
    if (lockedTier) return;
    const nextConfig = TIER_CONFIG[next];
    const nextAffordableMax = unlimitedGold ? nextConfig.maxBuyIn : Math.min(nextConfig.maxBuyIn, goldBalance);
    setTier(next);
    setBuyIn(Math.max(nextConfig.minBuyIn, Math.min(nextAffordableMax, nextConfig.maxBuyIn)));
  };

  const canAfford = (candidate: StakesTier) => unlimitedGold || goldBalance >= TIER_CONFIG[candidate].minBuyIn;
  const affordableNow = format === "cash" ? canAfford(tier) && buyIn <= affordableMax : canAfford(tier);

  return (
    <div className="profile-overlay" role="presentation" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onClose();
    }}>
      <section className="profile-modal buyin-modal" role="dialog" aria-modal="true" aria-labelledby="buyin-title">
        <header className="profile-modal-header">
          <div>
            <span>BUY-IN</span>
            <h2 id="buyin-title">{title}</h2>
          </div>
          <button className="modal-close" onClick={() => { tapSound(); onClose(); }} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="buyin-body">
          <p className="buyin-description">{description}</p>

          {onPlayerNameChange && (
            <label className="buyin-name" htmlFor="player-name">
              <span>Player name</span>
              <input
                id="player-name"
                value={playerName ?? ""}
                maxLength={18}
                onChange={(event) => onPlayerNameChange(event.target.value)}
                placeholder="Enter your name"
                autoComplete="nickname"
              />
            </label>
          )}

          {!lockedTier && (
            <div className="tier-grid">
              {STAKES_TIERS.map((candidate) => {
                const candidateConfig = TIER_CONFIG[candidate];
                const affordable = canAfford(candidate);
                return (
                  <button
                    type="button"
                    key={candidate}
                    className={clsx("tier-card", tier === candidate && "selected", !affordable && "unaffordable")}
                    disabled={!affordable}
                    onClick={() => { selectSound(); selectTier(candidate); }}
                  >
                    <strong>{candidateConfig.label}</strong>
                    <span>{candidateConfig.smallBlind} / {candidateConfig.bigBlind} blinds</span>
                    <small>
                      {affordable
                        ? `${candidateConfig.minBuyIn.toLocaleString()} Gold buy-in`
                        : `Need ${candidateConfig.minBuyIn.toLocaleString()} Gold`}
                    </small>
                  </button>
                );
              })}
            </div>
          )}

          {!unlimitedGold && !canAfford(tier) && <GoldShortfallHint needed={config.minBuyIn} />}

          {format === "cash" && (
            <div className="buyin-amount">
              <div className="buyin-amount-row">
                <span>Buy in for</span>
                <strong>{buyIn.toLocaleString()} chips</strong>
              </div>
              {config.minBuyIn < config.maxBuyIn && (
                <input
                  aria-label="Buy-in amount"
                  type="range"
                  min={config.minBuyIn}
                  max={Math.max(config.minBuyIn, affordableMax)}
                  step={config.bigBlind}
                  value={Math.min(buyIn, Math.max(config.minBuyIn, affordableMax))}
                  onChange={(event) => setBuyIn(Number(event.target.value))}
                  disabled={!canAfford(tier)}
                />
              )}
              <div className="buyin-gold-row">
                <span>Gold balance</span>
                <strong>{unlimitedGold ? "Unlimited" : goldBalance.toLocaleString()}</strong>
              </div>
              {!unlimitedGold && (
                <div className="buyin-gold-row">
                  <span>Remaining after buy-in</span>
                  <strong>{Math.max(0, goldBalance - buyIn).toLocaleString()}</strong>
                </div>
              )}
            </div>
          )}

          {format === "cash" && (
            <p className="buyin-rake">
              The house keeps {RAKE_PERCENT}% of a pot that sees a flop, at most {(config.bigBlind * RAKE_CAP_BB).toLocaleString()} chips
              at these stakes. Pots under {(config.bigBlind * RAKE_MIN_POT_BB).toLocaleString()} are free of it.
            </p>
          )}

          {allowFormats && (
            <div className="buyin-format">
              <span>Format</span>
              <div className="entry-segment" role="group" aria-label="Format">
                {TABLE_FORMATS.map((candidate) => (
                  <button
                    key={candidate.id}
                    type="button"
                    className={format === candidate.id ? "is-active" : undefined}
                    aria-pressed={format === candidate.id}
                    onClick={() => { selectSound(); setFormat(candidate.id); }}
                  >
                    {candidate.label}
                  </button>
                ))}
              </div>
              <small>{TABLE_FORMATS.find((candidate) => candidate.id === format)?.blurb}</small>
            </div>
          )}

          <footer className="buyin-footer">
            <button
              className="primary-action"
              type="button"
              disabled={pending || !affordableNow}
              onClick={() => {
                selectSound();
                if (format === "cash") {
                  onConfirm(tier, buyIn);
                } else {
                  onClose();
                  navigateWithOrb(() => router.push(`/games/${format === "heads-up" ? "heads-up" : "sit-and-go"}?tier=${tier}`));
                }
              }}
            >
              {pending
                ? "Please wait…"
                : format === "cash" ? confirmLabel : `Go to ${TABLE_FORMATS.find((candidate) => candidate.id === format)?.label}`}
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}
