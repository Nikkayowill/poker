"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Check, Hammer } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { INSTITUTION_LABELS, SUPPLY_GOODS, type CommunitySupply, type InstitutionId } from "@/lib/stackacres/institutions";
import { machineItemLabel, type MachineItemId } from "@/lib/stackacres/machine-items";
import {
  REVIVAL_MAX_STAGE,
  gateProgress,
  nextStage,
  repairBlock,
  type RevivalStages,
  type StageGate,
} from "@/lib/stackacres/revival";
import { repairGives } from "@/lib/stackacres/revival-gives";
import type { FarmActionResult } from "./farm-action-result";
import { contain } from "./sheet-scrim";
import { HeaderActionNote, type ActionNoteText } from "./action-note";
import { SWIPE_FROM_GOLD } from "./shop-parts";
import { SwipeToPay } from "./swipe-to-pay";

function gateLine(gate: StageGate, have: number): string {
  if (gate.kind === "deliveries") {
    return `${Math.min(have, gate.units).toLocaleString()} / ${gate.units.toLocaleString()} goods delivered to the ${INSTITUTION_LABELS[gate.to]} through the Supply Board`;
  }
  return `${INSTITUTION_LABELS[gate.of]} at stage ${gate.atLeast} (now ${have})`;
}

function Need({ met, children }: { met: boolean; children: ReactNode }) {
  return (
    <li className={met ? "is-met" : undefined}>
      <i aria-hidden="true">{met && <Check size={12} strokeWidth={3} />}</i>
      <span>
        {children}
        <span className="sr-only">{met ? " (ready)" : " (still needed)"}</span>
      </span>
    </li>
  );
}

interface RevivalSheetProps {
  institution: InstitutionId;
  stages: RevivalStages;
  community: CommunitySupply;
  held: (item: MachineItemId) => number;
  gold: number | null;
  busy: boolean;
  onRepair: () => Promise<FarmActionResult>;
  onClose: () => void;
}

export function RevivalSheet({ institution, stages, community, held, gold, busy, onRepair, onClose }: RevivalSheetProps) {
  const [note, setNote] = useState<ActionNoteText | null>(null);
  const [working, setWorking] = useState(false);
  const closeAll = useCallback(() => onClose(), [onClose]);
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(closeAll, !working);

  const label = INSTITUTION_LABELS[institution];
  const done = stages[institution];
  const next = nextStage(stages, institution);
  const block = repairBlock({ institution, stages, community, held, gold });
  const gate = next && gateProgress(next.stage.gate, stages, community);

  const repair = useCallback(async () => {
    if (working || busy) return;
    setWorking(true);
    setNote(null);
    const result = await onRepair();
    setWorking(false);
    setNote(result.ok ? { tone: "paid", text: `Stage ${done + 1} of the ${label} is done.` } : { tone: "refused", text: result.message });
  }, [working, busy, onRepair, done, label]);

  return (
    <div
      className="sa-sheet-scrim"
      role="presentation"
      onMouseDown={contain(onBackdropMouseDown)}
      onPointerDown={contain()}
      onPointerUp={contain()}
      onClick={contain()}
    >
      <section className="sa-sheet sa-contracts" role="dialog" aria-modal="true" aria-labelledby="sa-revival-title" onClick={contain()}>
        <header className="sa-sheet-head">
          <div>
            <p className="sa-clear-kicker">
              <Hammer size={13} aria-hidden="true" /> Town Revival
            </p>
            <h2 id="sa-revival-title">{label}</h2>
          </div>
          <HeaderActionNote note={note} />
          <button ref={closeButtonRef} type="button" className="sa-sheet-close" onClick={contain(closeAll)}>
            Done
          </button>
        </header>

        <p className="sa-sheet-note">
          Restored: stage {done} of {REVIVAL_MAX_STAGE}.
        </p>

        {institution === "gym" && (
          <p className="sa-sheet-note">
            {done === 0 ? "Closed until the first repair." : "Tap the door to enter. Tap the roof for repairs."}
          </p>
        )}
        {institution === "shelter" && done > 0 && (
          <p className="sa-sheet-note">Tap a city home to buy it as affordable housing.</p>
        )}

        {next && gate ? (
          <>
            <p className="sa-sheet-note">
              <strong>Stage {next.number} of {REVIVAL_MAX_STAGE} gives you:</strong> {repairGives(institution, next.number).join(". ")}.
            </p>
            <ul className="sa-revival-needs">
              <Need met={gate.met}>{gateLine(next.stage.gate, gate.have)}</Need>
              <Need met={gold === null || gold >= next.stage.cost.gold}>{next.stage.cost.gold.toLocaleString()} Gold</Need>
              {next.stage.cost.materials.map((material) => (
                <Need key={material.item} met={held(material.item) >= material.quantity}>
                  {machineItemLabel(material.item, material.quantity)} (you have {held(material.item).toLocaleString()})
                </Need>
              ))}
            </ul>
            {next.stage.gate.kind === "deliveries" && !gate.met && <p className="sa-sheet-note">{SUPPLY_GOODS[next.stage.gate.to]}</p>}
            {block === null && next.stage.cost.gold >= SWIPE_FROM_GOLD ? (
              <SwipeToPay label={`Swipe to repair for ${next.stage.cost.gold.toLocaleString()}`} busy={working || busy} onConfirm={() => void repair()} />
            ) : (
              <button type="button" className="sa-cta sa-contracts-ask" disabled={working || busy || block !== null} onClick={contain(() => void repair())}>
                Repair it
              </button>
            )}
          </>
        ) : (
          <p className="sa-sheet-note">The {label} is fully restored.</p>
        )}
      </section>
    </div>
  );
}
