import { Check } from "lucide-react";
import { isFishSpecies } from "@/lib/stackacres/fishing";
import { INSTITUTION_LABELS, supplyInstitutionOf, type CommunitySupply, type FilledSupply } from "@/lib/stackacres/institutions";
import { machineItemIcon, machineItemLabel } from "@/lib/stackacres/machine-items";
import { gateProgress, nextStage, type RevivalStages } from "@/lib/stackacres/revival";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import styles from "./supply-receipt.module.css";

export function deliveryLabel({ item, quantity }: FilledSupply) {
  return `${machineItemLabel(item, quantity)} to the ${INSTITUTION_LABELS[supplyInstitutionOf(item)]}`;
}

function thanks({ item }: FilledSupply) {
  if (item === "wool_blanket") return "Thanks for keeping the shelter beds warm.";
  if (supplyInstitutionOf(item) === "shelter") return "Thanks for helping us serve a hot supper.";
  if (item === "flour") return "Thanks for stocking the baking shelf.";
  if (isFishSpecies(item)) return "Thanks for bringing fresh fish to market.";
  return "Thanks for filling our produce baskets.";
}

export function SupplyReceipt({ delivery, community, revival, reward }: {
  delivery: FilledSupply;
  community: CommunitySupply;
  revival: RevivalStages;
  reward?: { gold: number; influence: number; upkeep?: number };
}) {
  const recipient = supplyInstitutionOf(delivery.item);
  const destination = INSTITUTION_LABELS[recipient];
  const next = nextStage(revival, recipient);
  const progress = next?.stage.gate.kind === "deliveries" ? gateProgress(next.stage.gate, revival, community) : null;
  return (
    <section className={styles.receipt} role={reward ? "status" : undefined} aria-label={reward ? "Delivered" : "Last delivery"}>
      <div className={styles.heading}>
        <StackAcresIcon name={machineItemIcon(delivery.item) as PainterName} size={32} />
        <div>
          <strong>{reward ? "Delivered" : "Last delivery"} · {deliveryLabel(delivery)}</strong>
          {reward && <p>{thanks(delivery)}</p>}
        </div>
      </div>
      {progress && (
        <>
          <div className={styles.goal}>
            <span>Next {destination} repair</span>
            <strong>{progress.have.toLocaleString()} / {progress.need} goods</strong>
          </div>
          {progress.met ? (
            <p><Check size={15} aria-hidden /> Supply goal met. Repairs still need materials and Gold.</p>
          ) : (
            <div className={styles.progress}>
              <progress value={progress.have} max={progress.need} aria-label={`${destination} supplies`} />
              <span>{progress.need - progress.have} more needed</span>
            </div>
          )}
        </>
      )}
      {!next && <p><Check size={15} aria-hidden /> All repairs complete at the {destination}.</p>}
      {reward && <p className={styles.reward}>{reward.gold.toLocaleString()} Gold · {reward.influence.toLocaleString()} Influence</p>}
      {reward?.upkeep ? <p>{reward.upkeep.toLocaleString()} of it went to land upkeep.</p> : null}
    </section>
  );
}
