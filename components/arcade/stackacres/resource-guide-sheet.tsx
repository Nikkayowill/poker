"use client";

import { useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, Backpack, BookOpen, Fish, Sandwich } from "lucide-react";
import { isFoodItem } from "@/lib/stackacres/energy";
import { isFishSpecies } from "@/lib/stackacres/fishing";
import type { Angler } from "@/lib/stackacres/fishing-trips";
import { LUNCH_CAPACITY } from "@/lib/stackacres/lunch";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import {
  GUIDE_ITEM_IDS,
  isObtainable,
  resourceGuideEntry,
  type GuideItemId,
  type ResourceGuideEntry,
} from "@/lib/stackacres/resource-guide";
import { Lunch, PackFood, type LunchProps } from "./lunch";
import { StackAcresFishLog } from "./stackacres-fish-log";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";

function heldOf(item: GuideItemId, inventory: StackAcresInventory) {
  return inventoryQuantity(inventory, item);
}

function ItemIcon({ entry, size }: { entry: ResourceGuideEntry; size: number }) {
  return <StackAcresIcon name={entry.icon as PainterName} size={size} />;
}

const FILTERS = [
  { label: "All", matches: () => true, empty: "Your inventory is empty. Gather wood or harvest crops to get started." },
  { label: "Lunch", icon: Sandwich, matches: isFoodItem, empty: "No meals to pack. Buy bread at the Bakery or cook at home." },
  { label: "Fish", icon: Fish, matches: isFishSpecies, empty: "No fish on hand. Try casting from the shore." },
];

export function FarmItems({ inventory, lunch, angler, initialItem = null }: {
  inventory: StackAcresInventory;
  lunch: LunchProps;
  angler: Angler;
  initialItem?: GuideItemId | null;
}) {
  const [filter, setFilter] = useState(FILTERS[0]);
  const [selected, setSelected] = useState<GuideItemId | "log" | null>(initialItem);
  const [showAll, setShowAll] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  useLayoutEffect(() => {
    const panel = content.current?.parentElement;
    if (panel) panel.scrollTop = selected ? 0 : listScroll.current;
  }, [selected]);

  const available = GUIDE_ITEM_IDS.filter(filter.matches);
  const listed = showAll ? available : available.filter(item => heldOf(item, inventory) > 0);
  const entry = selected && selected !== "log" ? resourceGuideEntry(selected) : null;
  const quantity = entry ? heldOf(entry.item, inventory) : 0;
  const showBag = !showAll && (filter.label === "Lunch" || (filter.label === "All" && !!lunch.meals?.length));
  function openItem(item: GuideItemId | "log") {
    if (!selected) listScroll.current = content.current?.parentElement?.scrollTop ?? 0;
    setSelected(item);
  }
  const fishLog = (
    <button type="button" className="sa-guide-back" onClick={() => openItem("log")}>
      <BookOpen size={16} aria-hidden="true" /> Fish Log
    </button>
  );

  return (
    <div className="sa-guide" ref={content}>
      {selected && (
        <button type="button" className="sa-guide-back" onClick={() => setSelected(null)}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to items
        </button>
      )}
      {selected === "log" ? (
        <section className="sa-inventory-log" aria-label="Fish Log">
          <StackAcresFishLog angler={angler} inventory={inventory} />
        </section>
      ) : entry && selected ? (
        <div className="sa-guide-detail">
          <h3>{entry.label}</h3>
          {isFoodItem(selected) && (quantity > 0 || lunch.meals?.includes(selected)) && (
            <>
              {quantity > 0 && lunch.meals && lunch.meals.length < LUNCH_CAPACITY && (
                <div className="sa-pack-list"><PackFood item={selected} {...lunch} /></div>
              )}
              <Lunch {...lunch} packedOnly showEnergy />
            </>
          )}
          {isFishSpecies(selected) && <div className="sa-items-actions">{fishLog}</div>}
          <div className="sa-guide-hero">
            <ItemIcon entry={entry} size={36} />
            <div>
              <p className="sa-guide-qty">{isFoodItem(selected) && lunch.meals?.includes(selected)
                ? `${quantity.toLocaleString()} unpacked`
                : `You have ${quantity.toLocaleString()}`}</p>
              <p className="sa-guide-desc">{entry.description}</p>
            </div>
          </div>

          <p className="sa-group-label">What it is for</p>
          <ul className="sa-guide-rows" aria-label="Uses">
            {entry.uses.map((use) => (
              <li key={`${use.kind}:${use.label}`}>
                <span className="sa-guide-row-text">
                  <strong>{use.label}</strong>
                  {use.detail && <small>{use.detail}</small>}
                </span>
              </li>
            ))}
          </ul>

          <p className="sa-group-label">Where to get more</p>
          <ul className="sa-guide-rows" aria-label="Sources">
            {entry.sources.map((source) => (
              <li key={source.label} className={clsx(!source.open && "is-closed")}>
                <span className="sa-guide-row-text">
                  <strong>{source.label}</strong>
                  {!source.open && <small>Not open yet. {source.note}</small>}
                </span>
              </li>
            ))}
          </ul>
          {!isObtainable(selected) && (
            <p className="sa-sheet-note">You cannot get more of this yet, so use what you have wisely.</p>
          )}
        </div>
      ) : (
        <>
          <div className="sa-items-heading">
            <h3>{showAll ? "Item guide" : "Inventory"}</h3>
            <div role="group" aria-label="Filter inventory" className="sa-inventory-filters">
              {FILTERS.map(option => (
                <button key={option.label} type="button" aria-pressed={filter === option}
                  onClick={() => setFilter(option)}>
                  {option.icon && <option.icon size={16} aria-hidden="true" />}
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          {showAll && (
            <div className="sa-items-actions">
              <button type="button" className="sa-guide-back" onClick={() => setShowAll(false)}>
                <Backpack size={16} aria-hidden="true" /> Only what I have
              </button>
            </div>
          )}
          {!listed.length && !(showBag && lunch.meals?.length) && (
            <p className="sa-sheet-note">{filter.empty}</p>
          )}
          <ul className="sa-guide-list" aria-label={showAll ? "Item guide" : "Items on hand"}>
            {listed.map((item) => {
              const row = resourceGuideEntry(item);
              const count = heldOf(item, inventory);
              return (
                <li key={item}>
                  <button
                    type="button"
                    className={clsx("sa-guide-item", count === 0 && "is-empty")}
                    aria-label={`${row.label}, ${count.toLocaleString()} held`}
                    onClick={() => openItem(item)}
                  >
                    <ItemIcon entry={row} size={22} />
                    <span className="sa-guide-item-name">{row.label}</span>
                    <strong>{count.toLocaleString()}</strong>
                  </button>
                </li>
              );
            })}
          </ul>
          {showBag && <Lunch {...lunch} packedOnly showEnergy />}
          {!showAll && (
            <div className="sa-items-actions">
              {filter.label === "Fish" && fishLog}
              <button type="button" className="sa-guide-back" onClick={() => {
                if (content.current?.parentElement) content.current.parentElement.scrollTop = 0;
                setShowAll(true);
              }}>
                <BookOpen size={16} aria-hidden="true" /> Show all {available.length} items
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
