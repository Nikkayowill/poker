"use client";

import { useState } from "react";
import { marketDirections, MARKET_BOOTH_WOOD, type MarketProgress } from "@/lib/stackacres/town-trade";
import type { Action } from "@/lib/stackacres/farm-actions";
import type { FarmActionResult } from "./farm-action-result";

export function MarketSetup({ counter, progress, wood, act }: {
  counter?: boolean;
  progress: MarketProgress;
  wood: number;
  act: (action: Action) => Promise<FarmActionResult>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const issue = counter && progress === "unlicensed";
  const build = !counter && progress === "licensed";
  async function submit() {
    setBusy(true);
    const result = await act({ action: issue ? "selling-license" : "build-market-booth" });
    setError(result.ok ? "" : result.message);
    setBusy(false);
  }
  return (
    <div className="sa-sheet-note">
      {issue ? "A selling license lets you build a booth in Town Square. Yours to keep on this farm." :
        <span role="status">{counter && "Licensed. "}{marketDirections(progress)}</span>}
      {(issue || build) && <button className="sa-cta" type="button" disabled={busy || (build && wood < MARKET_BOOTH_WOOD)} onClick={() => void submit()}>
        {issue ? "Get selling license · Free" : `Build booth · ${MARKET_BOOTH_WOOD} Wood (have ${wood})`}
      </button>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
