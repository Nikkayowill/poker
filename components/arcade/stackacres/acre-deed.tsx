"use client";

import { useCallback, useState } from "react";
import { acreById, type Acre, type StackAcresAcresView } from "@/lib/stackacres/acres";
import { affordable, buildShortfall, costLines, costSummary } from "@/lib/stackacres/build-cost";
import type { Action } from "@/lib/stackacres/farm-actions";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { BuildBar } from "./build-bar";
import type { FarmActionResult } from "./farm-action-result";
import { PayKey } from "./shop-parts";

interface AcreDeedProps {
  active: boolean;
  acres: StackAcresAcresView;
  gold: number;
  unlimitedGold: boolean;
  inventory: StackAcresInventory;
  act: (action: Action) => Promise<FarmActionResult>;
  onBought: () => void;
}

export interface AcreDeed {
  /** The acre on offer, for the farm to outline. */
  offered: Acre | null;
  open: (acreId: string) => void;
  controls: React.ReactNode;
}

export function useAcreDeed({ active, acres, gold, unlimitedGold, inventory, act, onBought }: AcreDeedProps): AcreDeed {
  const [acreId, setAcreId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  const open = useCallback((id: string) => {
    setNotice(null);
    setAcreId(id);
  }, []);

  const close = useCallback(() => {
    setNotice(null);
    setAcreId(null);
  }, []);

  const acre = acreId ? acreById(acreId) : null;
  const showing = active && acre !== null && !acres.owned.includes(acre.id) && acres.price !== null;

  const buy = () => {
    if (!acre || buying) return;
    setBuying(true);
    setNotice(null);
    void act({ action: "buy-acre", acreId: acre.id })
      .then((result) => {
        if (!result.ok) return setNotice(result.message);
        setAcreId(null);
        onBought();
      })
      .finally(() => setBuying(false));
  };

  let controls: React.ReactNode = null;
  if (showing && acre && acres.price) {
    const { price } = acres;
    const cost = {
      lines: costLines(
        price.gold,
        [
          { item: "wood", quantity: price.wood },
          { item: "stone", quantity: price.stone },
        ],
        unlimitedGold ? Number.MAX_SAFE_INTEGER : gold,
        inventory,
      ),
    };
    const short = buildShortfall(cost);
    const can = affordable(cost.lines);
    const say = `This acre is ${acre.width} by ${acre.height} squares: ${costSummary(cost)}. ${
      short ?? `Keeping it costs ${acres.upkeepEach} Gold on each real day you play.`
    }`;
    controls = (
      <BuildBar label="Buy this acre" problem={notice ?? (short && say)} say={say}>
        <PayKey price={price.gold} disabled={!can} busy={buying} tap="Buy" swipe={`Swipe to buy for ${price.gold.toLocaleString()}`} onPay={buy} />
        <button type="button" className="sa-sheet-close" onClick={close}>
          Not now
        </button>
      </BuildBar>
    );
  }

  return { offered: showing ? acre : null, open, controls };
}
