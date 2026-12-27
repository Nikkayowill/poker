/** What cuts the Long Meadow, and which one is in hand. */

import type { StackAcresShopLock } from "./shop-locks";
import { MEADOW_REGROW_MS, SCYTHE_REACH } from "./zones";

export const STACKACRES_CUTTERS = ["scythe", "mower"] as const;

export type StackAcresCutter = (typeof STACKACRES_CUTTERS)[number];

export const STACKACRES_STARTING_CUTTER = "scythe" satisfies StackAcresCutter;

/** The cutters Ray sells. */
export const STACKACRES_BUYABLE_CUTTERS = ["mower"] as const satisfies readonly Exclude<
  StackAcresCutter,
  typeof STACKACRES_STARTING_CUTTER
>[];

export type StackAcresBuyableCutter = (typeof STACKACRES_BUYABLE_CUTTERS)[number];

export interface StackAcresCutterDef extends StackAcresShopLock {
  label: string;
  blurb: string;
  price: number | null;
  icon: string;
  reach: number;
  regrowMs: number;
}

export const STACKACRES_CUTTER_DEFS: Readonly<Record<StackAcresCutter, StackAcresCutterDef>> = {
  scythe: {
    label: "Scythe",
    blurb: "The blade you started with. Cuts a narrow swathe.",
    price: null,
    icon: "ico-scythe",
    reach: SCYTHE_REACH,
    regrowMs: MEADOW_REGROW_MS,
  },
  mower: {
    label: "Mower",
    blurb: "Rolls where you steer it and leaves lawn lines. Cuts so low the grass takes three times as long to grow back.",
    price: 20_000,
    icon: "cutterMower",
    reach: SCYTHE_REACH * 1.2,
    regrowMs: MEADOW_REGROW_MS * 3,
    requiredQuestFlag: "crop_fields_unlocked",
  },
};

export function stackacresCutterDef(cutter: StackAcresCutter): StackAcresCutterDef {
  return STACKACRES_CUTTER_DEFS[cutter];
}

export function isStackAcresCutter(value: unknown): value is StackAcresCutter {
  return typeof value === "string" && (STACKACRES_CUTTERS as readonly string[]).includes(value);
}

export function isStackAcresBuyableCutter(value: unknown): value is StackAcresBuyableCutter {
  return typeof value === "string" && (STACKACRES_BUYABLE_CUTTERS as readonly string[]).includes(value);
}

/** The Scythe is always first. */
export function ownedStackAcresCutters(bought: readonly unknown[]): StackAcresCutter[] {
  const have = new Set<StackAcresCutter>([STACKACRES_STARTING_CUTTER]);
  for (const name of bought) if (isStackAcresBuyableCutter(name)) have.add(name);
  return STACKACRES_CUTTERS.filter((cutter) => have.has(cutter));
}

export function heldStackAcresCutter(
  picked: unknown,
  owned: readonly StackAcresCutter[],
): StackAcresCutter {
  if (isStackAcresCutter(picked) && owned.includes(picked)) return picked;
  return owned[owned.length - 1] ?? STACKACRES_STARTING_CUTTER;
}

