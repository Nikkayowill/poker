"use client";

/** Ray's Shop in the Barn: livestock, feed, tools and hunting gear. Lifted out of the farm screen as it was. */

import { buySound, panelSound } from "@/lib/audio/stackacres-sfx";
import { rayPortrait } from "@/lib/stackacres/ray-portrait";
import { Lock, Sparkles, X } from "lucide-react";
import { applyInfluenceDiscount, influenceTier, nextInfluenceTier } from "@/lib/stackacres/influence-tiers";
import { BuyQuantityControls, STORE_TABS, StoreCost, StoreShelf, type StoreTab } from "./shop-parts";
import clsx from "clsx";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresBuySection } from "./stackacres-district-panel";
import { STOCK_ICON } from "./stock-icon";
import { STACKACRES_FEED, STACKACRES_FEED_SHIPMENTS_PER_PURCHASE, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { evaluateStackAcresShopLock, type StackAcresShopProgress } from "@/lib/stackacres/shop-locks";
import { HUNTING_WEAPONS, RIFLE_HUNTING_LEVEL, WEAPON_PRICES } from "@/lib/stackacres/hunting";
import { levelForXp } from "@/lib/stackacres/skills";
import { HUNTING_TAG_PRICE } from "@/lib/stackacres/hunting-tags";
import { type Dispatch, Fragment, type PointerEvent as ReactPointerEvent, type SetStateAction } from "react";
import { STACKACRES_EQUIPMENT, STACKACRES_EQUIPMENT_DEFS } from "@/lib/stackacres/hoes";
import { nextToolTier, stackacresToolTierDef, toolUpgradePrice } from "@/lib/stackacres/equipment";
import { isStackAcresBuyableCutter, type StackAcresCutter, stackacresCutterDef } from "@/lib/stackacres/cutters";
import { type PainterName } from "./stackacres-art";
import type { BuyOption, LockedLivestock } from "@/lib/stackacres/district-panel";
import { type HuntView } from "@/lib/stackacres/hunt-types";
import { type PlayerProfile } from "@/lib/profile/types";
import { type Action } from "@/lib/stackacres/farm-actions";

export interface RayShopProps {
  setShowStore: Dispatch<SetStateAction<boolean>>;
  addStoreSplash: (key: string) => (event: ReactPointerEvent<HTMLButtonElement>) => void;
  storeSplashes: { id: number; key: string; x: number; y: number; }[];
  influence: number;
  storeTab: StoreTab;
  setStoreTab: Dispatch<SetStateAction<StoreTab>>;
  livestockBuyOptions: BuyOption[];
  isPending: (intent: string) => boolean;
  onSeed: (stock: StackAcresStock) => void;
  onBuyOutright: (stock: StackAcresStock) => void;
  onExpand: (stock: StackAcresStock) => void;
  lockedPens: LockedLivestock[];
  setClearing: Dispatch<SetStateAction<"farmstead" | "henhaven" | "oxfields" | "wallow" | null>>;
  feed: number;
  shopProgress: StackAcresShopProgress;
  gold: number;
  ask: (body: Action, options?: { after?: Promise<unknown>; }) => void;
  ownedWeapons: Readonly<Record<"bow" | "rifle", boolean>>;
  skills: Readonly<Record<"hunting" | "farming" | "forestry" | "fishing" | "husbandry" | "fitness", number>>;
  profile: PlayerProfile | null;
  hunt: HuntView | null;
  huntingTags: number;
  huntAssist: boolean;
  chooseHuntAssist: (on: boolean) => void;
  onPractice: () => void;
  equipment: ("steel_hoe" | "wide_hoe" | "copper_can" | "steel_can")[];
  needGold: (price: number) => string;
  toolTier: "trowel" | "iron-shovel" | "golden-spade";
  visibleCutters: ("scythe" | "mower")[];
  cutters: ("scythe" | "mower")[];
  cutter: "scythe" | "mower";
  pickCutter: (next: StackAcresCutter) => void;
}

export function RayShop({
  setShowStore,
  addStoreSplash,
  storeSplashes,
  influence,
  storeTab,
  setStoreTab,
  livestockBuyOptions,
  isPending,
  onSeed,
  onBuyOutright,
  onExpand,
  lockedPens,
  setClearing,
  feed,
  shopProgress,
  gold,
  ask,
  ownedWeapons,
  skills,
  profile,
  hunt,
  huntingTags,
  huntAssist,
  chooseHuntAssist,
  onPractice,
  equipment,
  needGold,
  toolTier,
  visibleCutters,
  cutters,
  cutter,
  pickCutter,
}: RayShopProps) {
  return (
    <div
      className="sa-store-scrim"
      role="dialog"
      aria-modal="true"
      aria-label="Ray's Shop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) { panelSound(); setShowStore(false); }
      }}
    >
      <div className="sa-store-card">
        <header className="sa-store-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={rayPortrait("happy")} alt="" className="sa-store-mark" />
          <h2>Ray&apos;s Shop</h2>
          <button
            type="button"
            className="sa-store-close"
            aria-label="Close"
            onPointerDown={addStoreSplash("close")}
            onClick={() => { panelSound(); setShowStore(false); }}
          >
            <X size={16} aria-hidden="true" />
            {storeSplashes
              .filter((splash) => splash.key === "close")
              .map((splash) => (
                <span
                  key={splash.id}
                  className="sa-splash"
                  style={{ left: splash.x, top: splash.y }}
                  aria-hidden="true"
                />
              ))}
          </button>
        </header>

        {(() => {
          const tier = influenceTier(influence);
          const next = nextInfluenceTier(influence);
          return (
            <p className="sa-store-favor">
              <Sparkles size={14} aria-hidden="true" />
              <strong>{tier.label}</strong>
              <span>
                {tier.discountBps > 0
                  ? `${tier.discountBps / 100}% off tools, cutters and feed.`
                  : "No discount yet."}
                {next &&
                  ` ${(next.threshold - influence).toLocaleString()} more Influence to ${next.label}.`}
              </span>
            </p>
          );
        })()}

        <div className="sa-store-tabs" role="tablist" aria-label="Store shelf">
          {STORE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={storeTab === tab.id}
              className={clsx("sa-store-tab", storeTab === tab.id && "sa-store-tab-active")}
              onPointerDown={addStoreSplash(tab.id)}
              onClick={() => { panelSound(); setStoreTab(tab.id); }}
            >
              <StackAcresIcon name={tab.icon} size={18} />
              <span>{tab.label}</span>
              {storeSplashes
                .filter((splash) => splash.key === tab.id)
                .map((splash) => (
                  <span
                    key={splash.id}
                    className="sa-splash"
                    style={{ left: splash.x, top: splash.y }}
                    aria-hidden="true"
                  />
                ))}
            </button>
          ))}
        </div>

        <div key={storeTab} className="sa-store-panel" role="tabpanel">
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
              {lockedPens.length > 0 && (
                <div className="sa-stock-cards">
                  {lockedPens.map((pen) => (
                    <div key={pen.stock} className="sa-stock-card is-locked sa-locked-pen">
                      <h3>
                        <StackAcresIcon name={STOCK_ICON[pen.stock]} size={20} />
                        {pen.label}
                      </h3>
                      <p className="sa-lock-hint">
                        <Lock size={13} aria-hidden="true" />
                        <span>Clear {pen.sectorLabel} to keep these</span>
                      </p>
                      <button
                        type="button"
                        className="sa-cta"
                        onClick={() => { panelSound(); setClearing(pen.sector); }}
                      >
                        Unlock {pen.sectorLabel}
                      </button>
                    </div>
                  ))}
                </div>
              )}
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
            </>
          )}

          {storeTab === "hunting" && (
            <>
              <StoreShelf icon="ico-bow">Weapons</StoreShelf>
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
                          !((profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= WEAPON_PRICES[each])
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
              </div>
              <StoreShelf icon="ico-huntingtag">Hunting Tags</StoreShelf>
              <div className="sa-stock-cards">
                <div className="sa-stock-card" data-testid="sa-buy-hunting-tag">
                  <StackAcresIcon name="ico-huntingtag" size={40} />
                  <h3>Hunting Tag</h3>
                  <p className="sa-stock-terms">
                    Lets you trail big game (deer, boar, elk, bear) in the Deep Woods or Far Field. Boar, elk and bear need the rifle. Small game needs no tag. A miss keeps the tag.
                    A clean shot uses it, and so does a bad one.
                  </p>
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
                      !((profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= (hunt?.tagPrice ?? HUNTING_TAG_PRICE))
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
              <button type="button" className="sa-cta" onClick={() => { panelSound(); setShowStore(false); onPractice(); }}>
                Practice the shot, free
              </button>
            </>
          )}

          {storeTab === "equipment" && (
            <>
              {(["can", "hoe"] as const).map((tool) => (
              <Fragment key={tool}>
              <StoreShelf icon={tool === "hoe" ? "ico-hoe" : "ico-watering-can"}>{tool === "hoe" ? "Hoes" : "Watering cans"}</StoreShelf>
              <div className="sa-stock-cards">
                {STACKACRES_EQUIPMENT.filter((kind) => STACKACRES_EQUIPMENT_DEFS[kind].tool === tool).map((kind) => {
                  const def = STACKACRES_EQUIPMENT_DEFS[kind];
                  const owned = equipment.includes(kind);
                  const locked = def.needs !== null && !equipment.includes(def.needs);
                  const enoughGold = (profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= def.gold;
                  return (
                    <div className="sa-stock-card" key={kind} data-testid={`sa-buy-${kind}`}>
                      <StackAcresIcon name={tool === "hoe" ? "ico-hoe" : "ico-watering-can"} size={32} />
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
                          <button
                            type="button"
                            className="sa-cta"
                            disabled={isPending(`buy-equipment:${kind}`) || !enoughGold}
                            onClick={() => {
                              buySound();
                              ask({ action: "buy-equipment", kind });
                            }}
                          >
                            {!enoughGold ? needGold(def.gold) : "Buy"}
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              </Fragment>
              ))}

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
                  (profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= price;
                const lock = evaluateStackAcresShopLock(def, shopProgress);
                return (
                  <div className="sa-stock-cards">
                    <div className={lock.isUnlocked ? "sa-stock-card" : "sa-stock-card is-locked"}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={def.sprite} alt="" className="sa-tool-art" width={72} height={72} />
                      <h3>{def.label}</h3>
                      <p className="sa-stock-terms">{def.blurb}</p>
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
                      <button
                        type="button"
                        className="sa-cta"
                        disabled={!lock.isUnlocked || isPending("upgrade-tool") || !affordable}
                        aria-describedby={lock.lockHint ? "sa-lock-hint-tool" : undefined}
                        onClick={() => { buySound(); ask({ action: "upgrade-tool" }); }}
                      >
                        {!lock.isUnlocked ? "Locked" : affordable ? "Buy" : needGold(price)}
                      </button>
                    </div>
                  </div>
                );
              })()}
              <p className="sa-sheet-note">
                A better spade makes a harvest more likely to come up rich, and a rich harvest
                brings in extra produce on top.
              </p>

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
                    (profile?.unlimitedGold ?? false) || (profile?.goldBalance ?? 0) >= price;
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
                          <button
                            type="button"
                            className="sa-cta"
                            disabled={!lock.isUnlocked || isPending("buy-cutter") || !affordable}
                            aria-describedby={lock.lockHint ? hintId : undefined}
                            onClick={() => {
                              if (!isStackAcresBuyableCutter(id)) return;
                              buySound();
                              ask({ action: "buy-cutter", cutter: id });
                            }}
                          >
                            {!lock.isUnlocked ? "Locked" : affordable ? "Buy" : needGold(price)}
                          </button>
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
        </div>
      </div>
    </div>
  );
}
