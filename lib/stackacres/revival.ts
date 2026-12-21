/**
 * Town Revival: the four institutions the farm helps restore, and what each stage asks.
 *
 * A stage opens once the town has had enough from the farm (deliveries to the shelter or grocery, added up
 * from filled supply orders in ./institutions.ts) or once another institution has come far enough. Then the
 * player repairs it, once, with Gold and materials. That repair is a permanent investment: Gold enters through
 * supply orders and leaves here, never per action (docs/stackacres-direction.md sections 0 and 3).
 *
 * WHAT IS STORED: only the stage each institution has been repaired to, one small row per institution in
 * `homestead_revival` (no row means stage 0). Everything else is worked out: deliveries from filled orders,
 * whether a stage is open from the other stages. Same posture as ./shop-locks.ts.
 *
 * Pure: the server's `repairStackAcresInstitution` and the repair sheet both read it, so they can't disagree.
 */

import { INSTITUTION_IDS, INSTITUTION_LABELS, type CommunitySupply, type InstitutionId, type SupplyInstitution } from "./institutions";
import { machineItemLabel, type MachineItemId } from "./machine-items";

export const REVIVAL_MAX_STAGE = 3;

/** How far each institution has been repaired, 0 (as found) to REVIVAL_MAX_STAGE. */
export type RevivalStages = Readonly<Record<InstitutionId, number>>;

export const FRESH_REVIVAL: RevivalStages = { shelter: 0, grocery: 0, gym: 0, safety: 0 };

/** What has to be true before a stage can be repaired, besides the stage before it. */
export type StageGate =
  | { readonly kind: "deliveries"; readonly to: SupplyInstitution; readonly units: number }
  | { readonly kind: "stage"; readonly of: InstitutionId; readonly atLeast: number };

/** The repair itself: some Gold, and materials the farm gathered or made. */
export interface StageCost {
  readonly gold: number;
  readonly materials: readonly { readonly item: MachineItemId; readonly quantity: number }[];
}

export interface RevivalStage {
  readonly gate: StageGate;
  readonly cost: StageCost;
}

const wood = (quantity: number) => ({ item: "wood", quantity }) as const;
const stone = (quantity: number) => ({ item: "stone", quantity }) as const;

/**
 * Three stages each, cheapest first. Gold runs 3,000 / 8,000 / 20,000, in line with a Far Field building
 * (2,500 to 8,000) and rising to a late-game sink. The shelter's later stages also take cloth and blankets,
 * since keeping it warm is the point of it.
 *
 * The gym and fire/police take no goods, so they open off the other two: helping people get back on their feet
 * at the shelter and grocery is what makes the town ready for them.
 */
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

/**
 * What each stage is called and what it changes, for Kayo to write. Empty until then; the sheet shows
 * "Stage 2 of 3" in their place.
 */
export const REVIVAL_STAGE_TEXT: Readonly<Record<InstitutionId, readonly { readonly title: string; readonly blurb: string }[]>> = {
  shelter: [{ title: "", blurb: "" }, { title: "", blurb: "" }, { title: "", blurb: "" }],
  grocery: [{ title: "", blurb: "" }, { title: "", blurb: "" }, { title: "", blurb: "" }],
  gym: [{ title: "", blurb: "" }, { title: "", blurb: "" }, { title: "", blurb: "" }],
  safety: [{ title: "", blurb: "" }, { title: "", blurb: "" }, { title: "", blurb: "" }],
};

/** The stage an institution would be repaired to next, or null once it is fully restored. */
export function nextStage(stages: RevivalStages, institution: InstitutionId): { number: number; stage: RevivalStage } | null {
  const done = stages[institution];
  if (done >= REVIVAL_MAX_STAGE) return null;
  return { number: done + 1, stage: REVIVAL_STAGES[institution][done] };
}

/** Whether a gate is met, and how far along it is, for the sheet's progress line. */
export function gateProgress(gate: StageGate, stages: RevivalStages, community: CommunitySupply): { met: boolean; have: number; need: number } {
  if (gate.kind === "deliveries") {
    const have = community[gate.to];
    return { met: have >= gate.units, have, need: gate.units };
  }
  const have = stages[gate.of];
  return { met: have >= gate.atLeast, have, need: gate.atLeast };
}

/** Why a repair can't happen yet, or null when it can. Checked in this order, so the answer names the first thing missing. */
export type RepairBlock =
  | { readonly kind: "done" }
  | { readonly kind: "gate"; readonly gate: StageGate; readonly have: number }
  | { readonly kind: "material"; readonly material: { readonly item: MachineItemId; readonly quantity: number }; readonly have: number }
  | { readonly kind: "gold"; readonly need: number; readonly have: number };

export function repairBlock(input: {
  readonly institution: InstitutionId;
  readonly stages: RevivalStages;
  readonly community: CommunitySupply;
  readonly held: (item: MachineItemId) => number;
  /** Null for an account that never runs out (dev and staff accounts). */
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

/** What to tell the player when a repair can't happen yet. */
export function repairBlockMessage(block: RepairBlock, institution: InstitutionId): string {
  const label = INSTITUTION_LABELS[institution];
  switch (block.kind) {
    case "done":
      return `The ${label} is fully restored.`;
    case "gate":
      return block.gate.kind === "deliveries"
        ? `The ${label} needs ${block.gate.units.toLocaleString()} deliveries from your Supply Board orders first. So far: ${block.have.toLocaleString()}.`
        : `Restore the ${INSTITUTION_LABELS[block.gate.of]} to stage ${block.gate.atLeast} first.`;
    case "material":
      return `This repair needs ${machineItemLabel(block.material.item, block.material.quantity)}. You have ${block.have.toLocaleString()}.`;
    case "gold":
      return `This repair costs ${block.need.toLocaleString()} Gold.`;
  }
}

/** Stages read back from storage, with anything unknown or out of range treated as untouched. */
export function revivalFromRows(rows: readonly { readonly institution: string; readonly stage: number }[]): RevivalStages {
  const stages: Record<InstitutionId, number> = { ...FRESH_REVIVAL };
  for (const row of rows) {
    if ((INSTITUTION_IDS as readonly string[]).includes(row.institution)) {
      stages[row.institution as InstitutionId] = Math.max(0, Math.min(REVIVAL_MAX_STAGE, Math.trunc(row.stage)));
    }
  }
  return stages;
}

/** A City prop that belongs to one stage band of an institution (art/stackacres-td/limezu/revival_props.py): shown
 *  while the stage is at least `from` and below `until`. */
export interface RevivalGate {
  readonly institution: InstitutionId;
  readonly from: number;
  readonly until?: number;
}

export function revivalGateShows(gate: RevivalGate, stages: RevivalStages): boolean {
  const stage = stages[gate.institution] ?? 0;
  return stage >= gate.from && (gate.until === undefined || stage < gate.until);
}

/** The building on the City map that stands for each institution, by its prop tag. */
export const INSTITUTION_OF_TAG: Readonly<Record<string, InstitutionId>> = {
  chapel: "shelter",
  grocery: "grocery",
  gym: "gym",
  firestation: "safety",
  policestation: "safety",
};
