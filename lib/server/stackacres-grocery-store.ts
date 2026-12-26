import "server-only";
import { staffConflict } from "./stackacres-staff";

import { z } from "zod";
import { STACKACRES_CROPS } from "@/lib/stackacres/catalogue";
import { isGroceryItemKind, type GroceryPlacement } from "@/lib/stackacres/grocery-layout";
import type { GroceryStock } from "@/lib/stackacres/grocery-economy";
import type { GroceryState } from "@/lib/stackacres/grocery";
import { adminClient } from "./supabase-admin";

/**
 * Persistence for the city grocery a player owns (lib/stackacres/grocery.ts), in `empire_grocery`
 * (20260926153050_stackacres_grocery.sql).
 *
 * Every write names the version it read and lands only if the row is still at it, bumping it by one. The
 * service reads, works out the change, and writes; a write that finds the row moved on changes nothing and
 * the service reads again. Paying for anything is the service's job.
 */

declare global {
  var __riverRoomStackAcresGrocery: Map<string, GroceryState> | undefined;
}

const memoryGrocery = globalThis.__riverRoomStackAcresGrocery ?? new Map<string, GroceryState>();
globalThis.__riverRoomStackAcresGrocery = memoryGrocery;

export function __resetStackAcresGroceryForTest(): void {
  memoryGrocery.clear();
}

const clone = (state: GroceryState): GroceryState => ({
  ...state,
  supply: state.supply && structuredClone(state.supply),
  staff: [...state.staff],
  layout: state.layout.map((item) => ({ ...item })),
  stock: { ...state.stock },
  till: { ...state.till },
});

function layoutOf(value: unknown): GroceryPlacement[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    if (typeof raw !== "object" || raw === null) return [];
    const item = raw as Record<string, unknown>;
    const kind = String(item.kind);
    if (typeof item.id !== "string" || !isGroceryItemKind(kind)) return [];
    const tx = typeof item.tx === "number" ? item.tx : null;
    const ty = typeof item.ty === "number" ? item.ty : null;
    return [{ id: item.id, kind, tx: tx === null || ty === null ? null : tx, ty: tx === null || ty === null ? null : ty }];
  });
}

// A reserved key inside the existing JSONB stock snapshot keeps delivery terms
// atomic with inventory through both ordinary saves and the payout receipt RPC.
const line = z.object({
  crop: z.enum(STACKACRES_CROPS), region: z.enum(["valley", "coast", "hills"]),
  quantity: z.number().int().positive(),
});
const supplySchema = z.object({
  day: z.number().int(), spent: z.number().int().nonnegative(), automatic: z.array(line),
  pending: z.array(line.extend({ arrival: z.number().int(), cost: z.number().int().positive() })),
});

function stockRow(state: Omit<GroceryState, "version">) {
  return state.supply ? { ...state.stock, _supply: state.supply } : state.stock;
}

export function stackAcresGroceryFromBatchRow(
  data: {
    staff: unknown[];
    layout: unknown;
    stock?: unknown;
    till_takings: number | string;
    till_wages: number | string;
    till_since: string;
    till_opened_at: string;
    collected: number | string;
    loan_owed: number | string;
    version: number | string;
  } | null,
): GroceryState | null {
  if (!data) return null;
  return {
    staff: (data.staff ?? []).map(String),
    layout: layoutOf(data.layout),
    stock: stockOf(data.stock),
    supply: supplySchema.optional().parse((data.stock as { _supply?: unknown } | null)?._supply),
    till: {
      takings: Number(data.till_takings),
      wages: Number(data.till_wages),
      since: new Date(String(data.till_since)).toISOString(),
      openedAt: new Date(String(data.till_opened_at)).toISOString(),
    },
    collected: Number(data.collected),
    loanOwed: Number(data.loan_owed ?? 0),
    version: Number(data.version),
  };
}

function stockOf(value: unknown): GroceryStock {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([item, quantity]) => {
    const amount = Number(quantity);
    return Number.isInteger(amount) && amount > 0 ? [[item, amount]] : [];
  })) as GroceryStock;
}

export async function readGrocery(profileId: string): Promise<GroceryState | null> {
  const supabase = adminClient();
  if (!supabase) {
    const state = memoryGrocery.get(profileId);
    return state ? clone(state) : null;
  }
  const { data, error } = await supabase
    .from("empire_grocery")
    .select("staff, layout, stock, till_takings, till_wages, till_since, till_opened_at, collected, loan_owed, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your store: ${error.message}`);
  return stackAcresGroceryFromBatchRow(data);
}

/** Takes the store over. False when this player already has it. */
export async function createGrocery(profileId: string, state: Omit<GroceryState, "version">): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if (memoryGrocery.has(profileId)) return false;
    if (staffConflict(profileId, "grocery", [], state.staff)) return false;
    memoryGrocery.set(profileId, clone({ ...state, version: 0 }));
    return true;
  }
  const { data, error } = await supabase
    .from("empire_grocery")
    .upsert(
      {
        profile_id: profileId,
        staff: state.staff,
        layout: state.layout,
        stock: stockRow(state),
        till_takings: state.till.takings,
        till_wages: state.till.wages,
        till_since: state.till.since,
        till_opened_at: state.till.openedAt,
        collected: state.collected,
        loan_owed: state.loanOwed,
        version: 0,
      },
      { onConflict: "profile_id", ignoreDuplicates: true },
    )
    .select("profile_id");
  if (error?.code === "23505") return false;
  if (error) throw new Error(`Could not take the store over: ${error.message}`);
  return (data ?? []).length > 0;
}

/** The store as its table holds it. */
export function groceryRow(state: Omit<GroceryState, "version">, version: number) {
  return {
    staff: state.staff,
    layout: state.layout,
    stock: stockRow(state),
    till_takings: state.till.takings,
    till_wages: state.till.wages,
    till_since: state.till.since,
    till_opened_at: state.till.openedAt,
    collected: state.collected,
    loan_owed: state.loanOwed,
    version,
  };
}

/**
 * Writes the store as `next` if it is still at `expected` (the version it was read at), moving it on by one.
 * True when this call wrote it.
 */
export async function writeGrocery(profileId: string, expected: number, next: Omit<GroceryState, "version">): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryGrocery.get(profileId);
    if (!current || current.version !== expected) return false;
    if (staffConflict(profileId, "grocery", current.staff, next.staff)) return false;
    memoryGrocery.set(profileId, clone({ ...next, version: expected + 1 }));
    return true;
  }
  const { data, error } = await supabase
    .from("empire_grocery")
    .update({ ...groceryRow(next, expected + 1), updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("version", expected)
    .select("profile_id");
  if (error?.code === "23505") return false;
  if (error) throw new Error(`Could not save your store: ${error.message}`);
  return (data ?? []).length > 0;
}
