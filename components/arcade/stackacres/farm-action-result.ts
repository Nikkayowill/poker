/** What a farm action answers to the code that sent it. Every sheet, panel and hook that sends an action reads this. */

import type { StackAcresShipment } from "@/lib/stackacres/sale-barn";

export type FarmActionResult =
  | {
      readonly ok: true;
      /** Only on `run-silo`: what to say of it. */
      readonly siloLine?: string;
      readonly reward?: { readonly gold: number; readonly influence: number; readonly upkeep?: number };
      readonly groceryPaid?: number;
      readonly groceryToLoan?: number;
      readonly restaurantPaid?: number;
      readonly loungePaid?: number;
      readonly shipped?: StackAcresShipment;
    }
  | { readonly ok: false; readonly message: string; /** The farm refused it and nothing on screen says why yet. */ readonly unsaid?: boolean; /** No answer came back. It may have been saved, and it is sent again on reconnecting. */ readonly unanswered?: boolean };
