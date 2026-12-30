/** The town: what Supply Board orders pay over a plain sale, what each repair takes, and what Influence saves. */
import { hashString, mulberry32 } from "@/lib/seeded-random";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { CONTRACT_RUNGS, contractableItems, drawContract, type ContractDef } from "@/lib/stackacres/contracts";
import { INFLUENCE_TIERS } from "@/lib/stackacres/influence-tiers";
import { INSTITUTION_IDS, INSTITUTION_LABELS, supplyInstitutionOf, type InstitutionId, type SupplyInstitution } from "@/lib/stackacres/institutions";
import { machineItemLabel } from "@/lib/stackacres/machine-items";
import type { MachineKind } from "@/lib/stackacres/machines";
import { REVIVAL_STAGES } from "@/lib/stackacres/revival";
import { repairGives } from "@/lib/stackacres/revival-gives";
import { animalRows, herdCap } from "./farm";
import type { Prices } from "./prices";

export interface OrderRow {
  item: string;
  quantity: number;
  countsFor: SupplyInstitution;
  pays: number;
  /** What a town buyer gives for the same goods. */
  sells: number;
  extra: number;
  influence: number;
}

export function orderRows(prices: Prices): OrderRow[] {
  return CONTRACT_RUNGS.map(({ item, quantity, goldReward, influenceReward }) => {
    const sells = quantity * prices[`sell.${item}`];
    return { item, quantity, countsFor: supplyInstitutionOf(item), pays: goldReward, sells, extra: goldReward - sells, influence: influenceReward };
  });
}

export interface RepairRow {
  institution: InstitutionId;
  label: string;
  stage: number;
  gold: number;
  goldSoFar: number;
  /** What the wood, stone and cloth would sell for. */
  materialValue: number;
  needs: string;
  gives: string;
}

export function repairRows(prices: Prices): RepairRow[] {
  return INSTITUTION_IDS.flatMap((institution) => {
    let goldSoFar = 0;
    return REVIVAL_STAGES[institution].map(({ gate, cost }, i) => {
      const gold = prices[`repair.${institution}.${i + 1}`];
      goldSoFar += gold;
      const first = gate.kind === "deliveries"
        ? `${gate.units} goods to the ${INSTITUTION_LABELS[gate.to]}`
        : `${INSTITUTION_LABELS[gate.of]} at stage ${gate.atLeast}`;
      return {
        institution, label: INSTITUTION_LABELS[institution], stage: i + 1, gold, goldSoFar,
        materialValue: cost.materials.reduce((sum, m) => sum + m.quantity * prices[`sell.${m.item}`], 0),
        needs: [first, ...cost.materials.map((m) => machineItemLabel(m.item, m.quantity))].join(", "),
        gives: repairGives(institution, i + 1).join(", "),
      };
    });
  });
}

export interface Farm {
  id: string;
  machines: readonly MachineKind[];
  stocks: readonly StackAcresStock[];
}

/** The board's own draws for a farm, one after another as each is filled. */
export function* ordersFor(farm: () => Farm, day: () => number): Generator<ContractDef | null, never> {
  const random = mulberry32(hashString(`${farm().id}:orders`));
  for (;;) {
    const { id, machines, stocks } = farm();
    yield drawContract(contractableItems({ machineKinds: machines, ownedStocks: stocks, inventory: {} }), random, { profile: id, day: day() });
  }
}

const FULL_KITCHEN: readonly MachineKind[] = ["mill", "oven", "counter", "stew_pot"];

/** Orders a farm fills before `done` is true, averaged over a few farms. Null when some never get there. */
export function ordersUntil(machines: readonly MachineKind[], done: (sums: { shelter: number; grocery: number; influence: number }) => boolean, farms = 20): number | null {
  const LIMIT = 300;
  let total = 0;
  for (let n = 0; n < farms; n++) {
    let day = 0;
    const sums = { shelter: 0, grocery: 0, influence: 0 };
    for (const order of ordersFor(() => ({ id: `town-${n}`, machines, stocks: [] }), () => day)) {
      if (!order || day === LIMIT) return null;
      day += 1;
      sums[supplyInstitutionOf(order.item)] += order.quantity;
      sums.influence += order.influenceReward;
      if (done(sums)) break;
    }
    total += day;
  }
  return total / farms;
}

export interface InfluenceRow {
  tier: string;
  influence: number;
  discountPercent: number;
  /** Board orders to get here, on a farm with the four kitchen machines. */
  orders: number;
  /** Saved a real day on Feed Sacks for a full herd of bought hens, sheep and cows, two visits a day. */
  feedSavedPerDay: number;
}

export function influenceRows(prices: Prices): InfluenceRow[] {
  const feedPerDay = animalRows(prices).filter((a) => a.mode === "own")
    .reduce((sum, a) => sum + herdCap(false) * a.feedCost * a.cyclesPerRealDay(2), 0);
  return INFLUENCE_TIERS.map(({ label, threshold, discountBps }) => ({
    tier: label, influence: threshold, discountPercent: discountBps / 100,
    orders: threshold === 0 ? 0 : ordersUntil(FULL_KITCHEN, (sums) => sums.influence >= threshold)!,
    feedSavedPerDay: (feedPerDay * discountBps) / 10_000,
  }));
}
