/**
 * Town Revival: the four institutions the farm helps restore, and what each stage asks. Only the repaired stage is
 * stored (no row means stage 0).
 */

import { INSTITUTION_IDS, INSTITUTION_LABELS, SUPPLY_GOODS, type CommunitySupply, type InstitutionId, type SupplyInstitution } from "./institutions";
import { machineItemLabel, type MachineItemId } from "./machine-items";

export const REVIVAL_MAX_STAGE = 3;

export type RevivalStages = Readonly<Record<InstitutionId, number>>;

export const FRESH_REVIVAL: RevivalStages = { shelter: 0, grocery: 0, gym: 0, safety: 0 };

/** Whole days since each institution was last repaired, or null when it never was. */
export type RepairedDaysAgo = Readonly<Record<InstitutionId, number | null>>;

export const NEVER_REPAIRED: RepairedDaysAgo = { shelter: null, grocery: null, gym: null, safety: null };

export function repairedDaysAgo(stages: RevivalStages, repairedAt: Readonly<Partial<Record<InstitutionId, string | null>>>, now: Date): RepairedDaysAgo {
  const days = (id: InstitutionId) => {
    const at = repairedAt[id];
    if (stages[id] < 1 || !at) return null;
    return Math.max(0, Math.floor((now.getTime() - Date.parse(at)) / 86_400_000));
  };
  return { shelter: days("shelter"), grocery: days("grocery"), gym: days("gym"), safety: days("safety") };
}

export type StageGate =
  | { readonly kind: "deliveries"; readonly to: SupplyInstitution; readonly units: number }
  | { readonly kind: "stage"; readonly of: InstitutionId; readonly atLeast: number };

interface StageCost {
  readonly gold: number;
  readonly materials: readonly { readonly item: MachineItemId; readonly quantity: number }[];
}

interface RevivalStage {
  readonly gate: StageGate;
  readonly cost: StageCost;
}

const wood = (quantity: number) => ({ item: "wood", quantity }) as const;
const stone = (quantity: number) => ({ item: "stone", quantity }) as const;

export const REVIVAL_STAGES: Readonly<Record<InstitutionId, readonly RevivalStage[]>> = {
  shelter: [
    { gate: { kind: "deliveries", to: "shelter", units: 8 }, cost: { gold: 3_000, materials: [wood(30), stone(15)] } },
    { gate: { kind: "deliveries", to: "shelter", units: 25 }, cost: { gold: 8_000, materials: [wood(60), stone(30), { item: "cloth", quantity: 2 }] } },
    { gate: { kind: "deliveries", to: "shelter", units: 60 }, cost: { gold: 20_000, materials: [wood(120), stone(60), { item: "wool_blanket", quantity: 4 }] } },
  ],
  grocery: [
    { gate: { kind: "deliveries", to: "grocery", units: 20 }, cost: { gold: 3_000, materials: [wood(30), stone(15)] } },
    { gate: { kind: "deliveries", to: "grocery", units: 60 }, cost: { gold: 8_000, materials: [wood(60), stone(30)] } },
    { gate: { kind: "deliveries", to: "grocery", units: 150 }, cost: { gold: 20_000, materials: [wood(120), stone(60)] } },
  ],
  gym: [
    { gate: { kind: "stage", of: "shelter", atLeast: 1 }, cost: { gold: 3_000, materials: [wood(30), stone(15)] } },
    { gate: { kind: "stage", of: "shelter", atLeast: 2 }, cost: { gold: 8_000, materials: [wood(60), stone(30)] } },
    { gate: { kind: "stage", of: "grocery", atLeast: 2 }, cost: { gold: 20_000, materials: [wood(120), stone(60)] } },
  ],
  safety: [
    { gate: { kind: "stage", of: "grocery", atLeast: 1 }, cost: { gold: 3_000, materials: [wood(30), stone(15)] } },
    { gate: { kind: "stage", of: "shelter", atLeast: 2 }, cost: { gold: 8_000, materials: [wood(60), stone(30)] } },
    { gate: { kind: "stage", of: "gym", atLeast: 2 }, cost: { gold: 20_000, materials: [wood(120), stone(60)] } },
  ],
};

export function nextStage(stages: RevivalStages, institution: InstitutionId): { number: number; stage: RevivalStage } | null {
  const done = stages[institution];
  if (done >= REVIVAL_MAX_STAGE) return null;
  return { number: done + 1, stage: REVIVAL_STAGES[institution][done] };
}

export function gateProgress(gate: StageGate, stages: RevivalStages, community: CommunitySupply): { met: boolean; have: number; need: number } {
  if (gate.kind === "deliveries") {
    const have = community[gate.to];
    return { met: have >= gate.units, have, need: gate.units };
  }
  const have = stages[gate.of];
  return { met: have >= gate.atLeast, have, need: gate.atLeast };
}

type RepairBlock =
  | { readonly kind: "done" }
  | { readonly kind: "gate"; readonly gate: StageGate; readonly have: number }
  | { readonly kind: "material"; readonly material: { readonly item: MachineItemId; readonly quantity: number }; readonly have: number }
  | { readonly kind: "gold"; readonly need: number; readonly have: number };

export function repairBlock(input: {
  readonly institution: InstitutionId;
  readonly stages: RevivalStages;
  readonly community: CommunitySupply;
  readonly held: (item: MachineItemId) => number;
  readonly gold: number | null;
}): RepairBlock | null {
  const next = nextStage(input.stages, input.institution);
  if (!next) return { kind: "done" };
  const gate = gateProgress(next.stage.gate, input.stages, input.community);
  if (!gate.met) return { kind: "gate", gate: next.stage.gate, have: gate.have };
  for (const material of next.stage.cost.materials) {
    const have = input.held(material.item);
    if (have < material.quantity) return { kind: "material", material, have };
  }
  if (input.gold !== null && input.gold < next.stage.cost.gold) return { kind: "gold", need: next.stage.cost.gold, have: input.gold };
  return null;
}

export function repairBlockMessage(block: RepairBlock, institution: InstitutionId): string {
  const label = INSTITUTION_LABELS[institution];
  switch (block.kind) {
    case "done":
      return `The ${label} is fully restored.`;
    case "gate":
      return block.gate.kind === "deliveries"
        ? `The ${label} needs ${block.gate.units.toLocaleString()} goods delivered through your Supply Board orders first. So far: ${block.have.toLocaleString()}. ${SUPPLY_GOODS[block.gate.to]}`
        : `Restore the ${INSTITUTION_LABELS[block.gate.of]} to stage ${block.gate.atLeast} first.`;
    case "material":
      return `This repair needs ${machineItemLabel(block.material.item, block.material.quantity)}. You have ${block.have.toLocaleString()}.`;
    case "gold":
      return `This repair costs ${block.need.toLocaleString()} Gold.`;
  }
}

export function revivalFromRows(rows: readonly { readonly institution: string; readonly stage: number }[]): RevivalStages {
  const stages: Record<InstitutionId, number> = { ...FRESH_REVIVAL };
  for (const row of rows) {
    if ((INSTITUTION_IDS as readonly string[]).includes(row.institution)) {
      stages[row.institution as InstitutionId] = Math.max(0, Math.min(REVIVAL_MAX_STAGE, Math.trunc(row.stage)));
    }
  }
  return stages;
}

export interface RevivalGate {
  readonly institution: InstitutionId;
  readonly from: number;
  readonly until?: number;
}

export function revivalGateShows(gate: RevivalGate, stages: RevivalStages): boolean {
  const stage = stages[gate.institution] ?? 0;
  return stage >= gate.from && (gate.until === undefined || stage < gate.until);
}

export const INSTITUTION_OF_TAG: Readonly<Record<string, InstitutionId>> = {
  chapel: "shelter",
  grocery: "grocery",
  gym: "gym",
  firestation: "safety",
  policestation: "safety",
};
