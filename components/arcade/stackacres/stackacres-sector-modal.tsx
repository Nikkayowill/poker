"use client";

import { Axe, Check, Lock, X } from "lucide-react";
import clsx from "clsx";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import {
  STACKACRES_SECTORS,
  sectorClearCheck,
  sectorLabel,
  type SectorId,
} from "@/lib/stackacres/sectors";
import { STACKACRES_ZONES } from "@/lib/stackacres/zones";
import { landClearingLine } from "@/lib/stackacres/land-clearing";

export interface StackAcresSectorModalProps {
  sector: SectorId;
  unlocked: readonly SectorId[];
  unitCount: number;
  upkeepOutstanding: number;
  opener: { name: string; hint: string | null } | null;
  progress: { cleared: number; total: number };
  onClose: () => void;
}

export function StackAcresSectorModal({
  sector,
  unlocked,
  unitCount,
  upkeepOutstanding,
  opener,
  progress,
  onClose,
}: StackAcresSectorModalProps) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose, true);
  const def = STACKACRES_SECTORS[sector];
  const check = sectorClearCheck(sector, { unlocked, unitCount });
  const requirements = [
    ...check.requirements,
    ...(upkeepOutstanding > 0
      ? [
          {
            label: `Settle ${upkeepOutstanding.toLocaleString()} Gold of land maintenance`,
            met: false,
          },
        ]
      : []),
  ];
  if (check.wild) {
    return (
      <div
        className="sa-sheet-scrim"
        role="dialog"
        aria-modal="true"
        aria-label={sectorLabel(sector)}
        onMouseDown={onBackdropMouseDown}
      >
        <div className="sa-sheet sa-clear-sheet">
          <header className="sa-sheet-head">
            <div>
              <p className="sa-clear-kicker">
                <Lock size={13} aria-hidden="true" /> Gate closed
              </p>
              <h2>{sectorLabel(sector)}</h2>
            </div>
            <button ref={closeButtonRef} type="button" className="sa-sheet-close" aria-label="Leave it" onClick={onClose}>
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <p className="sa-clear-blurb">{STACKACRES_ZONES[sector].blurb}</p>
          <p className="sa-clear-promise">{def.promise}</p>
          {opener && (
            <p className="sa-sheet-note">
              This gate opens when {opener.name} arrives.
              {opener.hint && <> Next step: {opener.hint}.</>}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="sa-sheet-scrim"
      role="dialog"
      aria-modal="true"
      aria-label={`Clear ${sectorLabel(sector)}`}
      onMouseDown={onBackdropMouseDown}
    >
      <div className="sa-sheet sa-clear-sheet">
        <header className="sa-sheet-head">
          <div>
            <p className="sa-clear-kicker">
              <Lock size={13} aria-hidden="true" /> Uncleared land
            </p>
            <h2>{sectorLabel(sector)}</h2>
          </div>
          <button ref={closeButtonRef} type="button" className="sa-sheet-close" aria-label="Leave it" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <p className="sa-clear-blurb">{STACKACRES_ZONES[sector].blurb}</p>
        <p className="sa-clear-promise">{def.promise}</p>

        <p className="sa-clear-price">
          <Axe size={18} aria-hidden="true" />
          <strong>{landClearingLine(progress)}</strong>
          <span>Nobody sells this land. Walk on and cut down what is standing.</span>
        </p>

        {requirements.length > 0 && (
          <ul className="sa-clear-reqs">
            {requirements.map((requirement) => (
              <li
                key={requirement.label}
                className={clsx("sa-clear-req", { "is-met": requirement.met })}
              >
                <span className="sa-clear-req-mark" aria-hidden="true">
                  {requirement.met ? <Check size={13} /> : <Lock size={12} />}
                </span>
                <span>{requirement.label}</span>
                <span className="sa-sr">{requirement.met ? " — done" : " — not yet"}</span>
              </li>
            ))}
          </ul>
        )}

        <p className="sa-sheet-note">
          Every tree and boulder you break pays into the barn. The land is yours when the last of it
          is down.
        </p>
      </div>
    </div>
  );
}
