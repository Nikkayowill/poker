/** What a Workshop action answers: what the work pass did, what a batch made, or what a sale paid. */

import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { ProcessedBatch, WorkSummary } from "./WorkshopModal";

export type WorkshopActionResult =
  | {
      readonly ok: true;
      readonly work?: WorkSummary;
      readonly processed?: ProcessedBatch;
      readonly sold?: { readonly item: MachineItemId; readonly quantity: number; readonly gold: number; readonly net: number };
    }
  | { readonly ok: false; readonly message: string };
