/**
 * The story events one client action would produce if the server says yes, so an open bubble's counter ticks at
 * once. The server runs the same reducer and its view wins.
 */

import { STACKACRES_FEED, isMarketLivestock } from "../catalogue";
import type { Action } from "../farm-actions";
import { RECIPE_CATALOGUE, isInstantRecipe } from "../recipes";
import type { StackAcresUnitSnapshot } from "../units";
import { stockZone } from "../world";
import type { StoryEvent } from "./events";

export interface StoryPredictContext {
  readonly units: readonly StackAcresUnitSnapshot[];
}

export function storyEventsForAction(body: Action, ctx: StoryPredictContext): StoryEvent[] {
  switch (body.action) {
    case "collect": {
      const named = body.unitIds ? new Set(body.unitIds) : null;
      const counts = new Map<StackAcresUnitSnapshot["stock"], number>();
      for (const unit of ctx.units) {
        if (named ? !named.has(unit.id) : unit.state !== "ready") continue;
        if (isMarketLivestock(unit.stock)) continue;
        counts.set(unit.stock, (counts.get(unit.stock) ?? 0) + 1);
      }
      return [...counts].map(([stock, count]) => ({ kind: "harvested", stock, count }));
    }
    case "water":
      return [{ kind: "watered", count: body.unitIds && body.unitIds.length > 1 ? body.unitIds.length : 1 }];
    case "feed":
      return [{ kind: "fed", count: 1 }];
    case "care":
      return [{ kind: "cared", count: 1 }];
    case "feed-pen": {
      const hungry = ctx.units.filter((u) => u.state === "hungry" && stockZone(u.stock) === body.zone).length;
      return hungry > 0 ? [{ kind: "fed", count: hungry }] : [];
    }
    case "buy-feed": {
      const item = STACKACRES_FEED[body.itemId];
      return item ? [{ kind: "feed-bought", servings: item.servings * body.quantity }] : [];
    }
    case "process":
      return isInstantRecipe(body.recipe)
        ? [{ kind: "processed", recipe: body.recipe, count: RECIPE_CATALOGUE[body.recipe].output.quantity * (body.batches ?? 1) }]
        : [];
    case "place-soil-tile":
      return [{ kind: "soil-placed", count: 1 }];
    case "fulfill-contract":
      return [{ kind: "contract-fulfilled" }];
    default:
      return [];
  }
}
