import { Refrigerator, ScrollText } from "lucide-react";
import { afterFlourSpend, flourFor, type FlourChoices } from "@/lib/stackacres/flour-choice";
import { FOOD_ENERGY } from "@/lib/stackacres/energy";
import { machineItemIcon, machineItemLabel } from "@/lib/stackacres/machine-items";
import { RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import styles from "./flour-choices.module.css";

function Icon({ item }: { item: "bread" | "flour" }) {
  return <StackAcresIcon name={machineItemIcon(item) as PainterName} size={22} />;
}

export function FlourImpact({ choices, amount, action, id }: {
  choices: FlourChoices;
  amount: number;
  action?: string;
  id?: string;
}) {
  const after = afterFlourSpend(choices, amount);
  if (!after) return null;
  return (
    <span className={styles.impact} data-short={Boolean(after.short)} id={id}>
      {action && `${action} → `}{after.remaining} Flour left
      {after.short !== null && (after.short ? ` · ${after.short} short for town` : " · Order covered")}
    </span>
  );
}

export function FlourSummary({ choices }: { choices: FlourChoices }) {
  const { held, order, bakery } = choices;
  return (
    <div className={styles.summary}>
      <strong><Icon item="flour" /> {held} Flour in barn</strong>
      {order && <span><ScrollText aria-hidden size={16} /> Town needs {order.quantity} Flour</span>}
      {bakery && <span><Refrigerator aria-hidden size={16} /> Bakery fridge · {bakery.stored} Flour{!bakery.room && " · Full"}</span>}
    </div>
  );
}

export function FlourDestinations({ choices }: { choices: FlourChoices }) {
  const { held, order, bakery, oven } = choices;
  const bread = RECIPE_CATALOGUE.bread.output;
  const cost = flourFor("bread");
  return (
    <section className={styles.compare} aria-label="Ways to use your flour">
      <FlourSummary choices={choices} />
      <div className={styles.options}>
        <div>
          <strong><Icon item="bread" /> House oven</strong>
          <span>{cost} Flour → {machineItemLabel(bread.item, bread.quantity)}</span>
          <span>+{FOOD_ENERGY.bread} energy each</span>
          {!oven ? <span>Build the Oven at home</span> : oven === "working" ? <span>Oven in use</span>
            : <FlourImpact choices={choices} amount={cost} />}
        </div>
        {order && (
          <div>
            <strong><ScrollText aria-hidden size={18} /> Supply Board</strong>
            <span>Deliver {order.quantity} Flour</span>
            <span>{order.goldReward.toLocaleString()} Gold · {order.influenceReward} Influence</span>
            {held >= order.quantity
              ? <span className={styles.impact}>{held - order.quantity} Flour left</span>
              : <span className={styles.impact} data-short="true">Need {order.quantity - held} more Flour</span>}
          </div>
        )}
        {bakery && (
          <div>
            <strong><Refrigerator aria-hidden size={18} /> Bakery fridge</strong>
            <span>For pickup orders</span>
            {bakery.room > 0 ? (
              <>
                <span>Bring 1 → {bakery.stored + 1} stored</span>
                <FlourImpact choices={choices} amount={1} />
              </>
            ) : <span>Fridge full</span>}
          </div>
        )}
      </div>
    </section>
  );
}
