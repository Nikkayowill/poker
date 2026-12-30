import type { ReactNode } from "react";
import clsx from "clsx";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

/** The bar under the map while something is being placed: one line, and its keys. */
export function BuildBar({ label, problem, say, children }: { label: string; problem?: string | null; say: string; children: ReactNode }) {
  return (
    <div className="sa-build-bar" role="toolbar" aria-label={label}>
      <p className={clsx("sa-build-say", problem && "is-problem")}>{problem ?? say}</p>
      <div className="sa-build-keys">{children}</div>
    </div>
  );
}

export function PlacingBar({
  label,
  notice,
  problem,
  say,
  storeLabel,
  onConfirm,
  onStore,
  onCancel,
}: {
  label: string;
  notice: string | null;
  /** Why it can't stand here, which also locks the tick. */
  problem: string | null;
  say: string;
  storeLabel: string;
  onConfirm: () => void;
  /** Null for a piece that is not standing yet. */
  onStore: (() => void) | null;
  onCancel: () => void;
}) {
  return (
    <BuildBar label={`Placing the ${label}`} problem={notice ?? problem} say={say}>
      <button type="button" className="sa-cta" disabled={problem !== null} onClick={onConfirm} aria-label="Put it here">
        ✓
      </button>
      {onStore && (
        <button type="button" className="sa-sheet-close" onClick={onStore}>
          {storeLabel}
        </button>
      )}
      <button type="button" className="sa-sheet-close" onClick={onCancel} aria-label="Cancel">
        ✕
      </button>
    </BuildBar>
  );
}

export function InStorage({ count }: { count: number }) {
  return <p className="sa-build-stored">{count === 1 ? "One in storage" : `${count} in storage`}: free to put down.</p>;
}

export function ArrangeKey({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="sa-build-open" onClick={onClick}>
      <StackAcresPixelIcon name="build" />
      <span>Arrange</span>
    </button>
  );
}

interface FurnitureTrayItem<K extends string> {
  kind: K;
  def: { label: string; blurb: string; gold: number; max: number };
  picture: ReactNode;
  gives: string | null;
  have: number;
  inStorage: number;
  full: boolean;
}

/** The furniture tray of a shop the player owns: two tabs, and a row for everything that can be bought. */
export function FurnitureTray<G extends string, K extends string>({
  label,
  groups,
  group,
  notes,
  items,
  gold,
  unlimitedGold,
  onGroup,
  onChoose,
  onClose,
}: {
  label: string;
  groups: readonly { id: G; label: string }[];
  group: G;
  notes: ReactNode;
  items: readonly FurnitureTrayItem<K>[];
  gold: number;
  unlimitedGold: boolean;
  onGroup: (group: G) => void;
  onChoose: (kind: K) => void;
  onClose: () => void;
}) {
  return (
    <div className="sa-build-tray-wrap">
      <section className="sa-sheet sa-build-tray sa-grocery-tray" aria-label={label}>
        <header className="sa-sheet-head sa-build-tray-head">
          <div className="sa-grocery-tray-tabs" role="tablist" aria-label="What to add">
            {groups.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={group === tab.id}
                className={clsx("sa-grocery-tray-tab", group === tab.id && "is-on")}
                onClick={() => onGroup(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button type="button" className="sa-sheet-close" onClick={onClose}>
            Close
          </button>
        </header>
        {notes}
        <ul className="sa-build-list">
          {items.map(({ kind, def, picture, gives, have, inStorage, full }) => {
            const short = inStorage > 0 || unlimitedGold ? 0 : Math.max(0, def.gold - gold);
            return (
              <li key={kind} className="sa-build-item sa-grocery-tray-item">
                {picture}
                <div className="sa-build-about">
                  <h3>{def.label}</h3>
                  {def.blurb && <p>{def.blurb}</p>}
                  {gives && <p className="sa-grocery-gives">{gives}</p>}
                  {inStorage > 0 ? (
                    <InStorage count={inStorage} />
                  ) : (
                    <p className="sa-build-cost">
                      <span className={clsx(short > 0 && "is-short")}>
                        {def.gold > 0 && <StackAcresPixelIcon name="coin" />}
                        {def.gold > 0 ? def.gold.toLocaleString() : "Free"}
                      </span>
                      <span className="sa-grocery-have">
                        {have} of {def.max}
                      </span>
                    </p>
                  )}
                </div>
                <button type="button" className="sa-cta" disabled={full || short > 0} onClick={() => onChoose(kind)}>
                  {inStorage > 0 ? "Place" : full ? (def.max === 1 ? "You have it" : "No room") : short > 0 ? `Need ${short.toLocaleString()}` : def.gold > 0 ? "Buy" : "Add"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
