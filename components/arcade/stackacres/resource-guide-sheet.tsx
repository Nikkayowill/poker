"use client";

import { useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import {
  GUIDE_DESTINATION_LABELS,
  GUIDE_ITEM_IDS,
  isObtainable,
  resourceGuideEntry,
  type GuideDestinationId,
  type GuideItemId,
  type ResourceGuideEntry,
} from "@/lib/stackacres/resource-guide";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";

function heldOf(item: GuideItemId, inventory: StackAcresInventory) {
  return inventoryQuantity(inventory, item);
}

function ItemIcon({ entry, size }: { entry: ResourceGuideEntry; size: number }) {
  return <StackAcresIcon name={entry.icon as PainterName} size={size} />;
}

export function FarmItems({ inventory, onOpenDestination }: {
  inventory: StackAcresInventory;
  onOpenDestination: (destination: GuideDestinationId) => void;
}) {
  const [selected, setSelected] = useState<GuideItemId | null>(null);
  const [showAll, setShowAll] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  useLayoutEffect(() => {
    const panel = content.current?.parentElement;
    if (panel) panel.scrollTop = selected ? 0 : listScroll.current;
  }, [selected]);

  const held = GUIDE_ITEM_IDS.filter((item) => heldOf(item, inventory) > 0);
  const listed = showAll || held.length === 0 ? GUIDE_ITEM_IDS : held;
  const entry = selected ? resourceGuideEntry(selected) : null;
  const quantity = selected ? heldOf(selected, inventory) : 0;

  return (
    <div className="sa-guide" ref={content}>
      {entry && selected ? (
        <div className="sa-guide-detail">
          <button type="button" className="sa-guide-back" onClick={() => setSelected(null)}>
            <ArrowLeft size={14} aria-hidden="true" /> Back to items
          </button>

          <h3>{entry.label}</h3>
          <div className="sa-guide-hero">
            <ItemIcon entry={entry} size={36} />
            <div>
              <p className="sa-guide-qty">You have {quantity.toLocaleString()}</p>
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
                {use.destination && (
                  <button
                    type="button"
                    className="sa-cta sa-guide-go"
                    onClick={() => onOpenDestination(use.destination!)}
                  >
                    {GUIDE_DESTINATION_LABELS[use.destination]}
                  </button>
                )}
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
                {source.open && source.destination && (
                  <button
                    type="button"
                    className="sa-cta sa-guide-go"
                    onClick={() => onOpenDestination(source.destination!)}
                  >
                    {GUIDE_DESTINATION_LABELS[source.destination]}
                  </button>
                )}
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
            <p className="sa-sheet-note">Select an item to see its uses and where to find it.</p>
            {held.length > 0 && (
              <button type="button" className="sa-guide-back" onClick={() => setShowAll((value) => !value)}>
                {showAll ? "Only what I have" : `Show all ${GUIDE_ITEM_IDS.length} items`}
              </button>
            )}
          </div>
          <ul className="sa-guide-list">
            {listed.map((item) => {
              const row = resourceGuideEntry(item);
              const count = heldOf(item, inventory);
              return (
                <li key={item}>
                  <button
                    type="button"
                    className={clsx("sa-guide-item", count === 0 && "is-empty")}
                    aria-label={`${row.label}, ${count.toLocaleString()} held`}
                    onClick={() => {
                      listScroll.current = content.current?.parentElement?.scrollTop ?? 0;
                      setSelected(item);
                    }}
                  >
                    <ItemIcon entry={row} size={22} />
                    <span className="sa-guide-item-name">{row.label}</span>
                    <strong>{count.toLocaleString()}</strong>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
