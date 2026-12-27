import "server-only";

import { randomUUID } from "node:crypto";
import {
  EMPIRE_BUILDINGS,
  isEmpireBuildingKind,
  layoutFingerprint,
  BUILDING_AREAS,
  type BuildingArea,
  type EmpireBuilding,
  type EmpireBuildingKind,
} from "@/lib/stackacres/empire-buildings";
import { adminClient } from "./supabase-admin";

interface StoredBuilding extends EmpireBuilding {
  w: number;
  h: number;
}

declare global {
  var __riverRoomStackAcresEmpireBuildings: Map<string, StoredBuilding[]> | undefined;
}

const memoryBuildings = globalThis.__riverRoomStackAcresEmpireBuildings ?? new Map<string, StoredBuilding[]>();
globalThis.__riverRoomStackAcresEmpireBuildings = memoryBuildings;

export function __resetStackAcresEmpireBuildingsForTest(): void {
  memoryBuildings.clear();
}

type EmpirePlacement = { placed: string } | "stale" | "overlap" | "missing";

function overlaps(a: { tx: number; ty: number; w: number; h: number }, b: { tx: number; ty: number; w: number; h: number }): boolean {
  return a.tx < b.tx + b.w && b.tx < a.tx + a.w && a.ty < b.ty + b.h && b.ty < a.ty + a.h;
}

export function stackAcresEmpireBuildingFromBatchRow(row: {
  id: unknown;
  kind: unknown;
  area?: unknown;
  tx: number | string | null;
  ty: number | string | null;
}): EmpireBuilding | null {
  const kind = String(row.kind);
  if (!isEmpireBuildingKind(kind)) return null;
  const area = BUILDING_AREAS.includes(String(row.area) as BuildingArea) ? (String(row.area) as BuildingArea) : "empire";
  return { id: String(row.id), kind, area, tx: row.tx === null ? null : Number(row.tx), ty: row.ty === null ? null : Number(row.ty) };
}

export async function listEmpireBuildings(profileId: string): Promise<EmpireBuilding[]> {
  const supabase = adminClient();
  if (!supabase) return (memoryBuildings.get(profileId) ?? []).map(({ id, kind, area, tx, ty }) => ({ id, kind, area, tx, ty }));
  const { data, error } = await supabase
    .from("empire_buildings")
    .select("id, kind, area, tx, ty")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Could not read your buildings: ${error.message}`);
  return (data ?? []).flatMap((row) => {
    const building = stackAcresEmpireBuildingFromBatchRow(row);
    return building ? [building] : [];
  });
}

/**
 * `id` is null for a new building, which is already paid for. `expected` is the layout the placement rules were
 * checked against (`layoutFingerprint`); "stale" when it has changed since.
 */
export async function placeEmpireBuilding(
  profileId: string,
  id: string | null,
  kind: EmpireBuildingKind,
  tx: number,
  ty: number,
  expected: string,
): Promise<EmpirePlacement>;
export async function placeEmpireBuilding(
  profileId: string,
  id: string | null,
  kind: EmpireBuildingKind,
  area: BuildingArea,
  tx: number,
  ty: number,
  expected: string,
): Promise<EmpirePlacement>;
export async function placeEmpireBuilding(
  profileId: string,
  id: string | null,
  kind: EmpireBuildingKind,
  areaOrTx: BuildingArea | number,
  txOrTy: number,
  tyOrExpected: number | string,
  maybeExpected?: string,
): Promise<EmpirePlacement> {
  const area = typeof areaOrTx === "number" ? "empire" : areaOrTx;
  const tx = typeof areaOrTx === "number" ? areaOrTx : txOrTy;
  const ty = typeof areaOrTx === "number" ? txOrTy : tyOrExpected as number;
  const expected = typeof areaOrTx === "number" ? tyOrExpected as string : maybeExpected as string;
  const { w, h } = EMPIRE_BUILDINGS[kind];
  const supabase = adminClient();
  if (!supabase) {
    const owned = memoryBuildings.get(profileId) ?? [];
    if (layoutFingerprint(owned) !== expected) return "stale";
    const spot = { tx, ty, w, h };
    if (owned.some((b) => (b.area ?? "empire") === area && b.id !== id && b.tx !== null && b.ty !== null && overlaps({ tx: b.tx, ty: b.ty, w: b.w, h: b.h }, spot))) {
      return "overlap";
    }
    if (id === null) {
      const building: StoredBuilding = { id: randomUUID(), kind, area, tx, ty, w, h };
      memoryBuildings.set(profileId, [...owned, building]);
      return { placed: building.id };
    }
    const building = owned.find((b) => b.id === id);
    if (!building) return "missing";
    Object.assign(building, { tx, ty, w, h });
    return { placed: building.id };
  }
  const { data, error } = await supabase.rpc("place_empire_building", {
    p_profile_id: profileId,
    p_id: id,
    p_kind: kind,
    p_area: area,
    p_tx: tx,
    p_ty: ty,
    p_w: w,
    p_h: h,
    p_expected: expected,
  });
  if (error) throw new Error(`Could not put the building down: ${error.message}`);
  const outcome = String(data);
  if (outcome === "stale" || outcome === "overlap" || outcome === "missing") return outcome;
  return { placed: outcome };
}

export async function pickUpEmpireBuilding(profileId: string, id: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const building = memoryBuildings.get(profileId)?.find((b) => b.id === id);
    if (!building || building.tx === null) return false;
    building.tx = null;
    building.ty = null;
    return true;
  }
  const { data, error } = await supabase
    .from("empire_buildings")
    .update({ tx: null, ty: null, updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("id", id)
    .not("tx", "is", null)
    .select("id");
  if (error) throw new Error(`Could not pick the building up: ${error.message}`);
  return (data ?? []).length > 0;
}
