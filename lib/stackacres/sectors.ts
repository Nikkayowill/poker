/**
 * Which land is open to a farm. Unlocks are derived as well as stored, so a farm that already did
 * the work is never locked out. The server and the client run the same functions.
 */

import type { StackAcresUnitSnapshot } from "./units";
import { stockZone } from "./world";
import { STACKACRES_ZONES, type ZoneId } from "./zones";
export type SectorId = ZoneId;

type SectorState = "home" | "claimable" | "wild";

export const HOME_SECTORS: readonly SectorId[] = ["farmstead", "henhaven"];

export const HOME_SECTOR: SectorId = "farmstead";

export const SECTOR_LADDER: readonly SectorId[] = ["wallow", "oxfields"];

const SECTOR_IDS: readonly SectorId[] = [...HOME_SECTORS, ...SECTOR_LADDER];

interface SectorDef {
  id: SectorId;
  state: SectorState;
  requires: SectorId | null;
}

export const STACKACRES_SECTORS: Readonly<Record<SectorId, SectorDef>> = {
  farmstead: {
    id: "farmstead",
    state: "home",
    requires: null,
  },
  henhaven: {
    id: "henhaven",
    state: "home",
    requires: null,
  },
  wallow: {
    id: "wallow",
    state: "claimable",
    requires: null,
  },
  oxfields: {
    id: "oxfields",
    state: "claimable",
    requires: "wallow",
  },
};

function isWildSector(id: SectorId): boolean {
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
