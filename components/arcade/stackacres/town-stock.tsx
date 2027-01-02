"use client";

import { buySound, panelSound } from "@/lib/audio/stackacres-sfx";
import { Binoculars, Lock, Sparkles } from "lucide-react";
import { applyInfluenceDiscount, influenceTier, townFavorLine } from "@/lib/stackacres/influence-tiers";
import { BuyOnce, BuyQuantityControls, StoreCost, StoreShelf, type StoreTab } from "./shop-parts";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresBuySection } from "./stackacres-district-panel";
import { groundFeedLines } from "@/lib/stackacres/feed-worth";
import { STACKACRES_FEED, STACKACRES_FEED_SHIPMENTS_PER_PURCHASE, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { evaluateStackAcresShopLock, type StackAcresShopProgress } from "@/lib/stackacres/shop-locks";
import { HUNTING_WEAPONS, RIFLE_HUNTING_LEVEL, WEAPON_PRICES } from "@/lib/stackacres/hunting";
import { levelForXp } from "@/lib/stackacres/skills";
import { HUNTING_TAG_PRICE, tagWorthLines } from "@/lib/stackacres/hunting-tags";
import { Fragment } from "react";
import { STACKACRES_EQUIPMENT, STACKACRES_EQUIPMENT_DEFS } from "@/lib/stackacres/hoes";
import { batchFor, type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { harvestChance, nextToolTier, stackacresToolTierDef, toolGainLine, toolUpgradePrice } from "@/lib/stackacres/equipment";
import { isStackAcresBuyableCutter, type StackAcresCutter, stackacresCutterDef } from "@/lib/stackacres/cutters";
import { type PainterName } from "./stackacres-art";
import type { BuyOption } from "@/lib/stackacres/district-panel";
import { type HuntView } from "@/lib/stackacres/hunt-types";
import { type Action } from "@/lib/stackacres/farm-actions";

const binoculars = STACKACRES_EQUIPMENT_DEFS.binoculars;

export interface TownStockProps {
  influence: number;
  storeTab: StoreTab;
  livestockBuyOptions: BuyOption[];
  isPending: (intent: string) => boolean;
  onSeed: (stock: StackAcresStock) => void;
  onBuyOutright: (stock: StackAcresStock) => void;
  onExpand: (stock: StackAcresStock) => void;
  feed: number;
  shopProgress: StackAcresShopProgress;
  gold: number;
  ask: (body: Action, options?: { after?: Promise<unknown>; }) => void;
  ownedWeapons: Readonly<Record<"bow" | "rifle", boolean>>;
  skills: Readonly<Record<"hunting" | "farming" | "forestry" | "fishing" | "husbandry" | "fitness", number>>;
  hunt: HuntView | null;
  huntingTags: number;
  huntAssist: boolean;
  chooseHuntAssist: (on: boolean) => void;
  onPractice: () => void;
  equipment: import("@/lib/stackacres/hoes").StackAcresEquipment[];
  needGold: (price: number) => string;
  visibleCutters: ("scythe" | "mower")[];
  cutters: ("scythe" | "mower")[];
  cutter: "scythe" | "mower";
  pickCutter: (next: StackAcresCutter) => void;
}

export function TownStock({
  influence,
  storeTab,
  livestockBuyOptions,
  isPending,
  onSeed,
  onBuyOutright,
  onExpand,
  feed,
  shopProgress,
  gold,
  ask,
  ownedWeapons,
  skills,
  hunt,
  huntingTags,
  huntAssist,
  chooseHuntAssist,
  onPractice,
  equipment,
  needGold,
  visibleCutters,
  cutters,
  cutter,
  pickCutter,
}: TownStockProps) {
  return (
    <>
      {(storeTab === "feed" || storeTab === "equipment") && (
        <p className="sa-store-favor">
          <Sparkles size={14} aria-hidden="true" />
          <strong>{influenceTier(influence).label}</strong>
          <span>{townFavorLine(influence)}</span>
        </p>
      )}
      {storeTab === "livestock" && (
        <>
          <p className="sa-sheet-note">
            Rent an animal for one batch, or buy one and it stays.
          </p>
          <div className="sa-panel-section">
            <StackAcresBuySection
              options={livestockBuyOptions}
              isPending={isPending}
              onSeed={onSeed}
              onBuyOutright={onBuyOutright}
              onExpand={onExpand}
            />
          </div>
        </>
      )}

      {storeTab === "feed" && (
        <>
          <p className="sa-sheet-note">
            You have <strong>{feed}</strong> {feed === 1 ? "serving" : "servings"}. A hungry animal makes nothing
            until you feed it. Sheep and cows eat Straw too.
          </p>
          <div className="sa-stock-cards">
            {Object.entries(STACKACRES_FEED).map(([id, item]) => {
              const lock = evaluateStackAcresShopLock(item, shopProgress);
              const price = applyInfluenceDiscount(item.cost, influence);
              const pending = isPending(`buy-feed:${id}`);
              return (
                <div
                  key={id}
                  className={lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}
                >
                  <h3>{item.label}</h3>
                  <p className="sa-stock-terms">{item.servings} servings, {Math.round(price / item.servings)} Gold each</p>
                  {/* The buy key carries the price, so it is only said here when there is no key, or a discount to see. */}
                  {(!lock.isUnlocked || price < item.cost) && (
                    <p className="sa-stock-yield">
                      {price < item.cost && (
                        <span className="sa-stock-was">{item.cost.toLocaleString()}</span>
                      )}{" "}
                      <StoreCost amount={price} />
                    </p>
                  )}
                  {lock.lockHint && (
                    <p className="sa-lock-hint" id={`sa-lock-hint-${id}`}>
                      <Lock size={13} aria-hidden="true" />
                      <span>{lock.lockHint}</span>
                    </p>
                  )}
                  {lock.isUnlocked ? (
                    <BuyQuantityControls
                      noun={id === "feed_sack" ? "sack" : "shipment"}
                      unitPrice={price}
                      maxQuantity={STACKACRES_FEED_SHIPMENTS_PER_PURCHASE}
                      gold={gold}
                      pending={pending}
                      onBuy={(quantity) => {
                        buySound();
                        ask({ action: "buy-feed", itemId: id, quantity });
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="sa-cta"
                      disabled
                      aria-describedby={lock.lockHint ? `sa-lock-hint-${id}` : undefined}
                    >
                      Locked
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {groundFeedLines().map((line) => <p key={line} className="sa-sheet-note">{line}</p>)}
        </>
      )}

      {storeTab === "hunting" && (
        <>
          <StoreShelf icon="ico-bow">Hunting gear</StoreShelf>
          <div className="sa-stock-cards">
            {HUNTING_WEAPONS.map((each) => {
              const owned = ownedWeapons[each];
              const locked = each === "rifle" && levelForXp(skills.hunting) < RIFLE_HUNTING_LEVEL;
              return (
                <div key={each} className="sa-stock-card" data-testid={`sa-buy-${each}`}>
                  <StackAcresIcon name={`ico-${each}`} size={40} />
                  <h3>{each === "bow" ? "Bow and arrows" : "Rifle"}</h3>
                  <p className="sa-stock-terms">
                    {each === "bow"
                      ? "For small game and deer. You draw it, and you have to get close."
                      : "Takes everything, boar, elk and bear too. Has a scope and reaches much further."}
                  </p>
                  <p className="sa-stock-yield">
                    <StoreCost amount={WEAPON_PRICES[each]} />
                  </p>
                  {locked && !owned && <p className="sa-sheet-note">Needs Hunting level {RIFLE_HUNTING_LEVEL}.</p>}
                  <button
                    type="button"
                    className="sa-cta"
                    disabled={
                      owned ||
                      locked ||
                      isPending("buy-hunting-weapon") ||
                      !(gold >= WEAPON_PRICES[each])
                    }
                    onClick={() => {
                      buySound();
                      ask({ action: "buy-hunting-weapon", weapon: each });
                    }}
                  >
                    {owned ? "Owned" : locked ? "Locked" : "Buy"}
                  </button>
                </div>
              );
            })}
            <div className="sa-stock-card" data-testid="sa-buy-binoculars">
              <Binoculars size={40} aria-hidden="true" />
              <h3>{binoculars.label}</h3>
              <p className="sa-stock-terms">{binoculars.blurb}</p>
              <p className="sa-stock-yield"><StoreCost amount={binoculars.gold} /></p>
              {equipment.includes("binoculars") ? (
                <button type="button" className="sa-cta" disabled>Owned</button>
              ) : gold >= binoculars.gold ? (
                <BuyOnce price={binoculars.gold} pending={isPending("buy-equipment:binoculars")} onBuy={() => {
                  buySound();
                  ask({ action: "buy-equipment", kind: "binoculars" });
                }} />
              ) : (
                <button type="button" className="sa-cta" disabled>{needGold(binoculars.gold)}</button>
              )}
            </div>
          </div>
          <StoreShelf icon="ico-huntingtag">Hunting Tags</StoreShelf>
          <div className="sa-stock-cards">
            <div className="sa-stock-card" data-testid="sa-buy-hunting-tag">
              <StackAcresIcon name="ico-huntingtag" size={40} />
              <h3>Hunting Tag</h3>
              <p className="sa-stock-terms">
                Lets you trail big game (deer, boar, elk, bear) in the Deep Woods. Boar, elk and bear need the rifle. Small game needs no tag. A miss keeps the tag.
                A clean shot uses it, and so does a bad one.
              </p>
              {tagWorthLines(hunt?.tagPrice ?? HUNTING_TAG_PRICE).map((line) => <p key={line} className="sa-stock-terms">{line}</p>)}
              <p className="sa-stock-yield">
                <StoreCost amount={hunt?.tagPrice ?? HUNTING_TAG_PRICE} />
              </p>
              <p className="sa-sheet-note">
                You hold {huntingTags}.{" "}
                {hunt
                  ? `${hunt.tagsLeft} of ${hunt.perWeek} on sale this game week${
                      hunt.tagsLeft === 0
                        ? `, back in ${hunt.daysLeft} game ${hunt.daysLeft === 1 ? "day" : "days"}`
                        : ""
                    }.`
                  : ""}
              </p>
              <button
                type="button"
                className="sa-cta"
                disabled={
                  isPending("buy-hunting-tag") ||
                  (hunt !== null && hunt.tagsLeft === 0) ||
                  !(gold >= (hunt?.tagPrice ?? HUNTING_TAG_PRICE))
                }
                onClick={() => {
                  buySound();
                  ask({ action: "buy-hunting-tag" });
                }}
              >
                {hunt !== null && hunt.tagsLeft === 0 ? "Sold out this week" : "Buy"}
              </button>
            </div>
          </div>
          <StoreShelf icon="ico-rifle">Aim</StoreShelf>
          <label className="sa-sheet-note" data-testid="sa-hunt-assist">
            <input
              type="checkbox"
              checked={huntAssist}
              onChange={(event) => chooseHuntAssist(event.target.checked)}
            />{" "}
            Easy aim: a bigger mark, but no prime cut.
          </label>
          <button type="button" className="sa-cta" onClick={() => { panelSound(); onPractice(); }}>
            Practice the shot, free
          </button>
        </>
      )}

      {storeTab === "equipment" && (
        <>
          {(["bag", "can", "hoe"] as const).map((tool) => (
          <Fragment key={tool}>
          <StoreShelf icon={tool === "bag" ? "ico-dish-bread" : tool === "hoe" ? "ico-hoe" : "ico-watering-can"}>{tool === "bag" ? "Lunch" : tool === "hoe" ? "Hoes" : "Watering cans"}</StoreShelf>
          <div className="sa-stock-cards">
            {STACKACRES_EQUIPMENT.filter((kind) => STACKACRES_EQUIPMENT_DEFS[kind].tool === tool).map((kind) => {
              const def = STACKACRES_EQUIPMENT_DEFS[kind];
              const owned = equipment.includes(kind);
              const locked = def.needs !== null && !equipment.includes(def.needs);
              const enoughGold = gold >= def.gold;
              return (
                <div className="sa-stock-card" key={kind} data-testid={`sa-buy-${kind}`}>
                  <StackAcresIcon name={tool === "bag" ? "ico-dish-bread" : tool === "hoe" ? "ico-hoe" : "ico-watering-can"} size={32} />
                  <h3>{def.label}</h3>
                  <p className="sa-stock-terms">{def.blurb}</p>
                  {owned ? (
                    <p className="sa-sheet-note">Yours.</p>
                  ) : locked && def.needs ? (
                    <p className="sa-sheet-note">Get the {STACKACRES_EQUIPMENT_DEFS[def.needs].label} first.</p>
                  ) : (
                    <>
                      <p className="sa-stock-yield">
                        <StoreCost amount={def.gold} />
                      </p>
                      {enoughGold ? (
                        <BuyOnce price={def.gold} pending={isPending(`buy-equipment:${kind}`)} onBuy={() => {
                          buySound();
                          ask({ action: "buy-equipment", kind });
                        }} />
                      ) : (
                        <button type="button" className="sa-cta" disabled>{needGold(def.gold)}</button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          </Fragment>
          ))}

          {visibleCutters.length > 0 && (
          <>
          <StoreShelf icon="ico-scythe">Cut the Grass</StoreShelf>
          <div className="sa-stock-cards">
            {visibleCutters.map((id) => {
              const def = stackacresCutterDef(id);
              const owned = cutters.includes(id);
              const lock = evaluateStackAcresShopLock(def, shopProgress);
              const listPrice = def.price ?? 0;
              const price = applyInfluenceDiscount(listPrice, influence);
              const affordable =
                gold >= price;
              const hintId = `sa-lock-hint-${id}`;
              return (
                <div
                  key={id}
                  className={owned || lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}
                >
                  <StackAcresIcon name={def.icon as PainterName} size={72} className="sa-tool-art" />
                  <h3>{def.label}</h3>
                  <p className="sa-stock-terms">{def.blurb}</p>
                  {owned ? (
                    <button
                      type="button"
                      className="sa-cta"
                      disabled={cutter === id}
                      onClick={() => pickCutter(id)}
                    >
                      {cutter === id ? "In hand" : "Use"}
                    </button>
                  ) : (
                    <>
                      <p className="sa-stock-yield">
                        {price < listPrice && (
                          <span className="sa-stock-was">{listPrice.toLocaleString()}</span>
                        )}{" "}
                        <StoreCost amount={price} />
                      </p>
                      {lock.lockHint && (
                        <p className="sa-lock-hint" id={hintId}>
                          <Lock size={13} aria-hidden="true" />
                          <span>{lock.lockHint}</span>
                        </p>
                      )}
                      {lock.isUnlocked && affordable ? (
                        <BuyOnce price={price} pending={isPending("buy-cutter")} onBuy={() => {
                          if (!isStackAcresBuyableCutter(id)) return;
                          buySound();
                          ask({ action: "buy-cutter", cutter: id });
                        }} />
                      ) : (
                        <button type="button" className="sa-cta" disabled aria-describedby={lock.lockHint ? hintId : undefined}>
                          {lock.isUnlocked ? needGold(price) : "Locked"}
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          </>
          )}
        </>
      )}
    </>
  );
}

export function SpadeUpgrade({
  toolTier, units, skills, gold, influence, shopProgress, ask, isPending, needGold,
}: Pick<TownStockProps, "skills" | "gold" | "influence" | "shopProgress" | "ask" | "isPending" | "needGold"> & {
  toolTier: "trowel" | "iron-shovel" | "golden-spade";
  units: readonly StackAcresUnitSnapshot[];
}) {
  return (
    <>
      <StoreShelf icon="toolGoldenSpade">Spade</StoreShelf>
      <div className="sa-tool-rack">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={stackacresToolTierDef(toolTier).sprite}
          alt=""
          className="sa-tool-art"
          width={96}
          height={96}
        />
        <div className="sa-tool-copy">
          <h3>{stackacresToolTierDef(toolTier).label}</h3>
          <p className="sa-stock-terms">{stackacresToolTierDef(toolTier).blurb}</p>
        </div>
      </div>
      {(() => {
        const next = nextToolTier(toolTier);
        const listPrice = toolUpgradePrice(toolTier);
        if (!next || listPrice === null) {
          return (
            <p className="sa-sheet-note">
              You hold the finest tool on the farm. Nothing left to buy here.
            </p>
          );
        }
        const price = applyInfluenceDiscount(listPrice, influence);
        const def = stackacresToolTierDef(next);
        // Unlimited Gold makes the spend a no-op on the server, so never disable on the balance.
        const affordable =
          gold >= price;
        const lock = evaluateStackAcresShopLock(def, shopProgress);
        const batches = units.filter((unit) => !unit.life?.idle).map((unit) => ({ stock: unit.stock, quantity: batchFor(unit) }));
        return (
          <div className="sa-stock-cards">
            <div className={lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={def.sprite} alt="" className="sa-tool-art" width={72} height={72} />
              <h3>{def.label}</h3>
              <p className="sa-stock-terms">{def.blurb} With your skills, {Number((100 * harvestChance(next, "carrot", skills)).toFixed(1))}% for crops and {Number((100 * harvestChance(next, "hen", skills)).toFixed(1))}% for animal goods.</p>
              <p className="sa-stock-terms">{toolGainLine(toolTier, next, price, batches, skills)}</p>
              <p className="sa-stock-yield">
                {price < listPrice && (
                  <span className="sa-stock-was">{listPrice.toLocaleString()}</span>
                )}{" "}
                <StoreCost amount={price} />
              </p>
              {lock.lockHint && (
                <p className="sa-lock-hint" id="sa-lock-hint-tool">
                  <Lock size={13} aria-hidden="true" />
                  <span>{lock.lockHint}</span>
                </p>
              )}
              {lock.isUnlocked && affordable ? (
                <BuyOnce price={price} pending={isPending("upgrade-tool")} onBuy={() => { buySound(); ask({ action: "upgrade-tool" }); }} />
              ) : (
                <button type="button" className="sa-cta" disabled aria-describedby={lock.lockHint ? "sa-lock-hint-tool" : undefined}>
                  {lock.isUnlocked ? needGold(price) : "Locked"}
                </button>
              )}
            </div>
          </div>
        );
      })()}
      <p className="sa-sheet-note">
        A better spade makes a harvest more likely to come up rich, and a rich harvest
        brings in extra produce on top.
      </p>

    </>
  );
}
