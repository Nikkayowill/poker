/**
 * Land you do not own yet, and what it costs. Unlocks are derived as well as stored, so a farm that already did
 * the work is never locked out. The server and the client run the same functions.
 */

import { STACKACRES_BASE_CAP, STACKACRES_STOCK, capFor, isStackAcresCrop, type StackAcresStock } from "./catalogue";
import { isHerdStock } from "./herd";
import type { StackAcresUnitSnapshot } from "./units";
import { stockZone } from "./world";
import { STACKACRES_ZONES, type ZoneId } from "./zones";
export type SectorId = ZoneId;

export type SectorState = "home" | "claimable" | "wild";

export const HOME_SECTORS: readonly SectorId[] = ["farmstead", "henhaven"];

export const HOME_SECTOR: SectorId = "farmstead";

export const SECTOR_LADDER: readonly SectorId[] = ["wallow", "oxfields"];

export const SECTOR_IDS: readonly SectorId[] = [...HOME_SECTORS, ...SECTOR_LADDER];

export interface SectorDef {
  id: SectorId;
  state: SectorState;
  clearCost: number;
  requires: SectorId | null;
  requiresUnits: number;
  promise: string;
}

export const STACKACRES_SECTORS: Readonly<Record<SectorId, SectorDef>> = {
  farmstead: {
    id: "farmstead",
    state: "home",
    clearCost: 0,
    requires: null,
    requiresUnits: 0,
    promise: "Home. The barn, the pond and the yard.",
  },
  henhaven: {
    id: "henhaven",
    state: "home",
    clearCost: 0,
    requires: null,
    requiresUnits: 0,
    promise: "Yours already. Every Hen Coop you keep stands here.",
  },
  wallow: {
    id: "wallow",
    state: "claimable",
    clearCost: 45_000,
    requires: null,
    requiresUnits: 4,
    promise: "Cleared, this becomes your Sheep Pens -- built where you put them.",
  },
  oxfields: {
    id: "oxfields",
    state: "claimable",
    clearCost: 100_000,
    requires: "wallow",
    requiresUnits: 6,
    promise: "Cleared, this becomes your Cattle Pens -- built where you put them.",
  },
};

export function isWildSector(id: SectorId): boolean {
  return STACKACRES_SECTORS[id].state === "wild";
}

export function sectorLabel(id: SectorId): string {
  return STACKACRES_ZONES[id].label;
}

export function unlockedSectors(
  cleared: readonly SectorId[],
  units: readonly Pick<StackAcresUnitSnapshot, "stock">[],
): SectorId[] {
  const open = new Set<SectorId>([...HOME_SECTORS, ...cleared]);
  for (const unit of units) open.add(stockZone(unit.stock));
  // A wild sector can never be open, whatever a row says: a legacy or hand-inserted row must not hand out empty
  // ground.
  return SECTOR_IDS.filter((id) => open.has(id) && !isWildSector(id));
}

export function isSectorUnlocked(id: SectorId, unlocked: readonly SectorId[]): boolean {
  return unlocked.includes(id);
}

export interface SectorRequirement {
  label: string;
  met: boolean;
}

export interface SectorClearCheck {
  id: SectorId;
  cost: number;
  ok: boolean;
  requirements: SectorRequirement[];
  alreadyOpen: boolean;
  wild: boolean;
}

export function sectorClearCheck(
  id: SectorId,
  context: { unlocked: readonly SectorId[]; unitCount: number },
): SectorClearCheck {
  const def = STACKACRES_SECTORS[id];
  if (def.state === "wild") {
    return { id, cost: def.clearCost, ok: false, requirements: [], alreadyOpen: false, wild: true };
  }
  if (isSectorUnlocked(id, context.unlocked)) {
    return { id, cost: def.clearCost, ok: false, requirements: [], alreadyOpen: true, wild: false };
  }

  const requirements: SectorRequirement[] = [];
  if (def.requires) {
    requirements.push({
      label: `Clear ${sectorLabel(def.requires)} first`,
      met: isSectorUnlocked(def.requires, context.unlocked),
    });
  }
  if (def.requiresUnits > 0) {
    requirements.push({
      label: `Keep ${def.requiresUnits} crops or animals going (you have ${context.unitCount})`,
      met: context.unitCount >= def.requiresUnits,
    });
  }

  return {
    id,
    cost: def.clearCost,
    ok: requirements.every((requirement) => requirement.met),
    requirements,
    alreadyOpen: false,
    wild: false,
  };
}

export const CROP_FIELDS_UPKEEP_PLOTS = STACKACRES_BASE_CAP;

export function unlockedPlotCount(
  unlocked: readonly SectorId[],
  capacity: Readonly<Partial<Record<StackAcresStock, number>>>,
  cropFieldsUnlocked: boolean,
): number {
  const stockTotal = STACKACRES_STOCK.reduce((total, stock) => {
    if (isStackAcresCrop(stock)) return total;
    if (isHerdStock(stock)) return total;
    const zone = stockZone(stock);
    if (!isSectorUnlocked(zone, unlocked)) return total;
    return total + capFor(capacity[stock] ?? 0);
  }, 0);
  return stockTotal + (cropFieldsUnlocked ? CROP_FIELDS_UPKEEP_PLOTS : 0);
}

/**
 * THE LAND FEE USED TO LIVE HERE, in Bushels. It moved to ./upkeep.ts when the
 * farm went single-currency, and it kept the two things this pass got right --
 * the charge base is still slots on cleared ground (`unlockedPlotCount`,
 * above) and the first three plots are still free. What changed is the
 * denomination and, more importantly, the SHAPE: the fee is netted out of what
 * a harvest pays and clamped at it, rather than debited from a balance, which
 * is what answers this file's own original objection to a Gold-denominated
 * upkeep.
 */
