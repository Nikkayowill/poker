"use client";

/** Cora's seed stall in Town Square. Lifted out of the farm screen as it was. */

import { buySound, panelSound } from "@/lib/audio/stackacres-sfx";
import { inSeason, SEED_SELLER, SEED_SELLER_NAME, seedSellerLine } from "@/lib/stackacres/seed-seller";
import { Lock, X } from "lucide-react";
import { StackAcresSpeech } from "./stackacres-speech";
import { firstDaysComplete, type FirstDaysState } from "@/lib/stackacres/first-days";
import { cropStress, forecast } from "@/lib/stackacres/weather";
import { calendar, outdoorDays, plantingWindow, regions } from "@/lib/stackacres/regional";
import { cropPurpose, STACKACRES_CATALOGUE, STACKACRES_SEED_BAGS_PER_PURCHASE, type SeedStock, type StackAcresCrop } from "@/lib/stackacres/catalogue";
import { marketQuote, npcLine } from "@/lib/stackacres/regional-supply";
import { STACKACRES_YIELDS } from "@/lib/stackacres/items";
import { handWaterExtra } from "@/lib/stackacres/water-can";
import { wantedForLine } from "@/lib/stackacres/recipe-uses";
import { BuyQuantityControls, StoreCost } from "./shop-parts";
import { type Dispatch, type SetStateAction } from "react";
import { type Action } from "@/lib/stackacres/farm-actions";

export interface SeedSellerSheetProps {
  setShowSeedSeller: Dispatch<SetStateAction<boolean>>;
  openSeeds: StackAcresCrop[];
  growDay: number;
  /** Ray's first-days list, or null before it loads. */
  firstDaysState: FirstDaysState | null;
  /** Seeds the forecast and the market, so every farm sees its own. Empty before the farm loads. */
  farmId: string;
  seedStock: SeedStock;
  isPending: (intent: string) => boolean;
  gold: number;
  ask: (body: Action, options?: { after?: Promise<unknown>; }) => void;
  ownsMarket: boolean;
  lockedSeedGroups: { line: string; labels: string; }[];
}

export function SeedSellerSheet({
  setShowSeedSeller,
  openSeeds,
  growDay,
  firstDaysState,
  farmId,
  seedStock,
  isPending,
  gold,
  ask,
  ownsMarket,
  lockedSeedGroups,
}: SeedSellerSheetProps) {
  return (
    <div
      className="sa-store-scrim"
      role="dialog"
      aria-modal="true"
      aria-label="Seed seller"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) { panelSound(); setShowSeedSeller(false); }
      }}
    >
      <div className="sa-store-card">
        <header className="sa-store-head">
          <h2>{SEED_SELLER_NAME}&rsquo;s Seeds</h2>
          <button
            type="button"
            className="sa-store-close"
            aria-label="Close"
            onClick={() => { panelSound(); setShowSeedSeller(false); }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel">
      <StackAcresSpeech
        who={SEED_SELLER}
        name={SEED_SELLER_NAME}
        line={seedSellerLine(openSeeds, growDay, !firstDaysState || firstDaysState.hidden || firstDaysComplete(firstDaysState), forecast(farmId, growDay + 1).rain)}
      />
      <div className="sa-seed-weather">
      <p className="sa-stock-terms">River Valley · {calendar(growDay).name} {calendar(growDay).date} of 14 · Greenhouses grow year-round</p>
      <p className="sa-stock-yield">{["Today", "Tomorrow", "Day 3"].map((label, i) => {
        const weather = forecast(farmId, growDay + i);
        return label + " " + weather.condition + " " + weather.temperature + "°C";
      }).join(" · ")}</p>
      </div>
      <div className="sa-stock-cards">
        {openSeeds.map((crop) => {
          const def = STACKACRES_CATALOGUE[crop];
          const held = seedStock[crop] ?? 0;
          const days = outdoorDays(crop, growDay);
          const quote = marketQuote(farmId, crop, growDay);
          const future = marketQuote(farmId, crop, growDay + days);
          const risk = STACKACRES_YIELDS[crop].quantity > 1 && cropStress(farmId, crop, growDay, days) >= 4;
          const expected = STACKACRES_YIELDS[crop].quantity - Number(risk);
          const extra = handWaterExtra(crop, days);
          const { stock, next } = npcLine(farmId, crop, growDay);
          const pending = isPending(`buy-seed:${crop}`);
          const wantedFor = wantedForLine(STACKACRES_YIELDS[crop].item);
          return (
            <div key={crop} className="sa-stock-card sa-seed-plan">
              <div className="sa-seed-head">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/stackacres-td/ui/items/crop-${crop}.png`} alt="" width={22} height={30} />
                <h3>{def.label}</h3>
                {held > 0 && <span className="sa-seed-held">You have {held}</span>}
                <StoreCost amount={def.seedCost} />
              </div>
              <p className="sa-seed-facts">
                Ready in {days} farm {days === 1 ? "day" : "days"} · {inSeason(crop, growDay) ? "In season" : "Out of season"} · {def.needsWater ? "Water daily" : "No watering"}
              </p>
              <p className="sa-seed-facts">Sells for about {(expected * future.price).toLocaleString()} Gold{expected > 1 ? ` (${expected} at ${future.price.toLocaleString()} each)` : ""}{extra > 0 ? `. Water it by hand for ${extra > 1 ? "up to " : ""}${extra} more.` : ""}</p>
              <BuyQuantityControls
                noun="seed"
                unitPrice={def.seedCost}
                maxQuantity={STACKACRES_SEED_BAGS_PER_PURCHASE}
                gold={gold}
                pending={pending}
                onBuy={(quantity) => {
                  buySound();
                  ask({ action: "buy-seed", crop, quantity });
                }}
              />
              {risk && <p className="sa-stock-wanted">Weather risk. {def.needsWater ? "Hand-water it or plant" : "Plant it"} under glass, or lose one.</p>}
              {cropPurpose(crop) && <p className="sa-stock-wanted">{cropPurpose(crop)}</p>}
              {wantedFor && <p className="sa-stock-wanted">{wantedFor}</p>}
              <details>
                <summary>Market details</summary>
                <p>Best outdoors · {plantingWindow(crop)}</p>
                <p>Town buys at {quote.price} G · {quote.need} needed daily · {quote.shortage ? quote.shortage + " short" : "supplied"}</p>
                <p>At harvest · {expected} × {future.price} G ≈ {expected * future.price - def.seedCost} G after seed, before care and upkeep</p>
                {!ownsMarket && (
                  <p>
                    Market · {stock ? stock + " in stock" : "Sold out"}. {regions[next.region].name} sends {next.quantity} in {next.arrival - growDay}d at 6 AM · {next.wholesale} G each + {next.freight} G freight
                    {next.condition === "Storm" || next.condition === "Frost" ? " · " + next.condition + " delay" : ""}
                  </p>
                )}
              </details>
            </div>
          );
        })}
      </div>
      {lockedSeedGroups.map((group) => (
        <p key={group.line} className="sa-lock-hint">
          <Lock size={13} aria-hidden="true" />
          <span>
            {group.line}: {group.labels}
          </span>
        </p>
      ))}
        </div>
      </div>
    </div>
  );
}
