"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Bookmark, Check, ChevronLeft, ChevronRight, Glasses, Lock, Shirt, User, X } from "lucide-react";
import { isWearable, itemsFor, lookKey, sameLook, wardrobeItem, withBody, withColour, withItem } from "@/lib/stackacres/wardrobe/look";
import { EARNED_PIECES } from "@/lib/stackacres/wardrobe/earned";
import { INSTITUTION_LABELS } from "@/lib/stackacres/institutions";
import {
  OPTIONAL_SLOTS,
  type FarmerLook,
  type FarmerWardrobeState,
  type WardrobeCatalogue,
  type WardrobeItem,
  type WardrobeSlot,
} from "@/lib/stackacres/wardrobe/types";
import { lpcColour } from "@/lib/stackacres/wardrobe/lpc/convert";
import type { MirrorPose } from "./wardrobe-bake";
import { useEscape } from "./use-escape";

type Tab = WardrobeSlot | "body" | "outfits";

const GROUPS = [
  { label: "Appearance", icon: User, parts: [["body", "Face"], ["hair", "Hair"], ["beard", "Beard"]] },
  { label: "Clothing", icon: Shirt, parts: [["outfit", "Sets"], ["top", "Tops"], ["bottom", "Bottoms"], ["shoes", "Shoes"]] },
  { label: "Accessories", icon: Glasses, parts: [["hat", "Hat"], ["glasses", "Glasses"], ["neck", "Neckwear"]] },
  { label: "Saved", icon: Bookmark, parts: [["outfits", "Outfits"]] },
] as const;

const FACINGS = ["Front", "Left", "Back", "Right"];

/** A second press sooner than this is the back half of a double tap, not an answer to "Tap again". */
const CONFIRM_AFTER_MS = 400;

interface WardrobeSheetProps {
  catalogue: WardrobeCatalogue;
  state: FarmerWardrobeState;
  owned: ReadonlySet<string>;
  gold: number;
  first: boolean;
  renderPreview: (look: FarmerLook) => Promise<readonly MirrorPose[]>;
  onSave: (look: FarmerLook) => Promise<string | null>;
  onSaveOutfit: (slot: number, look: FarmerLook | null) => Promise<string | null>;
  onBuy: (itemId: string) => Promise<string | null>;
  onClose: () => void;
}

function Preview({ look, facing, render }: { look: FarmerLook; facing: number; render: WardrobeSheetProps["renderPreview"] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [frames, setFrames] = useState<readonly MirrorPose[] | null>(null);
  const [closeUp, setCloseUp] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      render(look).then(
        (next) => {
          if (!live) return;
          setFrames(next);
          setFailed(false);
        },
        () => {
          if (live) setFailed(true);
        },
      );
    }, 60);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [look, render, retry]);
  useEffect(() => {
    const canvas = ref.current;
    const frame = frames?.[facing]?.[closeUp ? "portrait" : "figure"];
    if (!canvas || !frame) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
  }, [frames, facing, closeUp]);
  return (
    <>
      <div className="sa-wardrobe-glass">
        <canvas
          ref={ref}
          width={closeUp ? 32 : 48}
          height={closeUp ? 32 : 48}
          className="sa-wardrobe-figure"
          aria-label={closeUp ? "Your farmer’s portrait" : "Your farmer"}
          role="img"
        />
        {failed && <button type="button" className="sa-wardrobe-retry" onClick={() => setRetry(retry + 1)}>Retry preview</button>}
      </div>
      <button type="button" className="sa-wardrobe-view" onClick={() => setCloseUp(!closeUp)}>
        {closeUp ? "Full body" : "Portrait"}
      </button>
    </>
  );
}

/** Only request visible tiles once scrolling or dye changes have settled. The main mirror goes first. */
function Thumbnail({ look, item, render }: {
  look: FarmerLook;
  item?: WardrobeItem;
  render: WardrobeSheetProps["renderPreview"];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const portrait = item && ["hair", "hat", "beard", "glasses", "neck"].includes(item.slot);
  const size = portrait ? 32 : 48;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let live = true;
    let timer: number;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (!entry.isIntersecting) return;
      timer = window.setTimeout(() => {
        observer.disconnect();
        void render(item ? withItem(look, item.slot, item) : look).then(([front]) => {
          if (!live) return;
          const ctx = canvas.getContext("2d");
          ctx?.clearRect(0, 0, size, size);
          ctx?.drawImage(portrait ? front.portrait : front.figure, 0, 0);
        }).catch(() => {
          // Labels and the main mirror remain usable if a single tile cannot load.
          if (live) canvas.getContext("2d")?.clearRect(0, 0, size, size);
        });
      }, 180);
    });
    observer.observe(canvas);
    return () => {
      live = false;
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [look, item, render, portrait, size]);
  return <canvas ref={ref} aria-hidden="true" className="sa-wardrobe-thumb" width={size} height={size} />;
}

function earnedHint(itemId: string): string | null {
  const piece = EARNED_PIECES[itemId];
  return piece ? `Restore the ${INSTITUTION_LABELS[piece.institution]} to stage ${piece.stage} to earn it.` : null;
}

export function WardrobeSheet({
  catalogue,
  state,
  owned,
  gold,
  first,
  renderPreview,
  onSave,
  onSaveOutfit,
  onBuy,
  onClose,
}: WardrobeSheetProps) {
  const [look, setLook] = useState<FarmerLook>(state.look);
  const [tab, setTab] = useState<Tab>(first ? "body" : "outfit");
  const group = GROUPS.find(({ parts }) => parts.some(([id]) => id === tab))!;
  const [hideHat, setHideHat] = useState(true);
  const showHatOption = tab === "hair" && !!look.picks.hat.item;
  const preview = useMemo(() => showHatOption && hideHat ? withItem(look, "hat", null) : look, [look, showHatOption, hideHat]);
  const separates = tab === "outfit" && !!(look.picks.top?.item || look.picks.bottom?.item);
  const [facing, setFacing] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);

  // A save another farm or screen got to first brings back a newer confirmed look, so the try-on starts again from it.
  const confirmed = lookKey(state.look);
  const [seen, setSeen] = useState(confirmed);
  if (seen !== confirmed) {
    setSeen(confirmed);
    setLook(state.look);
    setArmed(null);
  }

  const armedAt = useRef(0);
  /** Spending, replacing and clearing take two separate presses. True on the second. */
  const pressedTwice = (key: string, at: number) => {
    if (armed !== key) {
      armedAt.current = at;
      setArmed(key);
      return false;
    }
    if (at - armedAt.current < CONFIRM_AFTER_MS) return false;
    setArmed(null);
    return true;
  };

  const slot: WardrobeSlot | null = tab === "body" || tab === "outfits" ? null : tab;
  const items = slot ? itemsFor(catalogue, slot, look.body) : [];
  const picked = slot ? look.picks[slot] : null;
  const pickedItem = picked?.item ? wardrobeItem(catalogue, picked.item) : null;

  // On a short phone the price of a locked piece starts below the fold of the panel, so picking one brings it up.
  const lockedLine = useRef<HTMLDivElement>(null);
  const lockedPick = pickedItem && !isWearable(pickedItem, owned) ? pickedItem.id : null;
  useEffect(() => {
    if (lockedPick) lockedLine.current?.scrollIntoView({ block: "nearest" });
  }, [lockedPick]);

  useEscape(onClose, !first && !busy);

  const unowned = useMemo(
    () =>
      Object.values(look.picks)
        .map((pick) => (pick.item ? wardrobeItem(catalogue, pick.item) : null))
        .filter((item): item is WardrobeItem => item !== null && !isWearable(item, owned)),
    [catalogue, look, owned],
  );

  const run = async (work: () => Promise<string | null>, done?: () => void) => {
    setBusy(true);
    setNote(null);
    const error = await work().catch(() => "That did not go through.");
    setBusy(false);
    if (error) setNote(error);
    else done?.();
  };

  // Said where the picking happens, and only for pieces whose own buy or earn line is not already on screen. In the
  // footer it drew over the turn arrows on a small phone.
  const elsewhere = unowned.filter((item) => item.id !== pickedItem?.id);

  const swatches = (target: WardrobeSlot) => {
    const pick = look.picks[target];
    const item = pick?.item ? wardrobeItem(catalogue, pick.item) : null;
    if (!item || !pick?.colour) return null;
    const selected = lpcColour(item.id, pick.colour);
    const custom = selected.startsWith("#");
    return (
      <div className="sa-wardrobe-swatches" role="group" aria-label={`${item.label} colour`}>
        {item.tint && (
          <label className={clsx("sa-wardrobe-custom", custom && "is-on")}>
            <input
              type="color"
              aria-label={`Custom ${target} colour`}
              value={custom ? selected : catalogue.colours[selected]?.swatch ?? "#888888"}
              onChange={event => setLook(withColour(look, target, event.target.value))}
            />
            Custom
          </label>
        )}
        {item.colours.filter(id => id.includes(":")).map((id) => {
          const colour = catalogue.colours[id];
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected === id}
              aria-label={colour?.label ?? id}
              title={colour?.label ?? id}
              className={clsx("sa-wardrobe-swatch", selected === id && "is-on")}
              style={{ background: colour?.swatch ?? "#888" }}
              onClick={() => setLook(withColour(look, target, id))}
            />
          );
        })}
      </div>
    );
  };

  function changePart(id: Tab) {
    setTab(id);
    setArmed(null);
  }

  return (
    <div className="sa-store-scrim sa-wardrobe-scrim" role="dialog" aria-modal="true" aria-label={first ? "Make your farmer" : "Wardrobe"}>
      <div className="sa-store-card sa-wardrobe-card">
        <header className="sa-store-head">
          <Shirt size={20} aria-hidden="true" />
          <h2>{first ? "Make your farmer" : "Wardrobe"}</h2>
          {!first && (
            <button type="button" className="sa-store-close" aria-label="Close" disabled={busy} onClick={onClose}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </header>

        <div className="sa-wardrobe-body" inert={busy}>
          <div className="sa-wardrobe-stage">
            <Preview look={preview} facing={facing} render={renderPreview} />
            <div className="sa-wardrobe-turn">
              <button type="button" aria-label="Turn left" onClick={() => setFacing((facing + 3) % 4)}>
                <ChevronLeft size={22} aria-hidden="true" />
              </button>
              <span>{FACINGS[facing]}</span>
              <button type="button" aria-label="Turn right" onClick={() => setFacing((facing + 1) % 4)}>
                <ChevronRight size={22} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="sa-wardrobe-picker">
            <div className="sa-wardrobe-groups" role="tablist" aria-label="Wardrobe category">
              {GROUPS.map((section) => (
                <button key={section.label} type="button" role="tab" aria-selected={group === section}
                  onClick={() => changePart(section.parts[0][0])}>
                  <section.icon size={18} aria-hidden="true" />
                  {section.label}
                </button>
              ))}
            </div>
            {group.parts.length > 1 && (
              <div className="sa-wardrobe-parts" role="tablist" aria-label={group.label}>
                {group.parts.map(([id, label]) => id === "beard" && look.body !== "male" ? null : (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => changePart(id)}>
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div key={tab} className="sa-wardrobe-panel" role="tabpanel" aria-label={group.label}>
              {showHatOption && (
                <label className="sa-wardrobe-hat">
                  <input type="checkbox" checked={hideHat} onChange={event => setHideHat(event.target.checked)} />
                  Hide hat in preview
                </label>
              )}
              {separates && <p className="sa-wardrobe-hint">You’re wearing separates. Pick a set to replace your top and bottoms.</p>}
              {elsewhere.length > 0 && (
                <p className="sa-wardrobe-hint">Buy, earn or take off the {elsewhere.map((item) => item.label).join(" and ")} to keep this look.</p>
              )}

              {tab === "body" && (
                <>
                  <p className="sa-wardrobe-label">Body</p>
                  <div className="sa-wardrobe-choices" role="radiogroup" aria-label="Body type">
                    {(["male", "female"] as const).map(body => (
                      <button type="button" key={body} role="radio" aria-checked={look.body === body}
                        className={clsx("sa-wardrobe-choice", look.body === body && "is-on")}
                        onClick={() => setLook(withBody(look, body, catalogue))}>
                        {body === "male" ? "Male" : "Female"}
                      </button>
                    ))}
                  </div>
                  <p className="sa-wardrobe-label">Skin</p>
                  {swatches("skin")}
                  <p className="sa-wardrobe-label">Eyes</p>
                  {swatches("eyes")}
                </>
              )}

              {slot && (
                <>
                  {pickedItem && !separates && (
                    <p className="sa-wardrobe-label">{pickedItem.label}{slot === "beard" && " · Matches hair colour"}</p>
                  )}
                  {!separates && swatches(slot)}
                  <div className="sa-wardrobe-choices" role="radiogroup" aria-label={group.parts.find(([id]) => id === slot)?.[1]}>
                    {OPTIONAL_SLOTS.includes(slot) && (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={!picked?.item}
                        className={clsx("sa-wardrobe-choice", !picked?.item && "is-on")}
                        onClick={() => setLook(withItem(look, slot, null))}
                      >
                        {slot === "top" || slot === "bottom" || slot === "shoes" ? "Use outfit" : "None"}
                      </button>
                    )}
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={!separates && picked?.item === item.id}
                        className={clsx("sa-wardrobe-choice", !separates && picked?.item === item.id && "is-on")}
                        onClick={() => {
                          setLook(withItem(look, slot, item));
                          setArmed(null);
                        }}
                      >
                        <Thumbnail look={preview} item={item} render={renderPreview} />
                        {!separates && picked?.item === item.id && <Check size={15} aria-hidden="true" />}
                        {item.label}
                        {!isWearable(item, owned) && (
                          <em className="sa-wardrobe-price">
                            <Lock size={11} aria-hidden="true" /> {item.earned ? "Earned" : item.price?.toLocaleString()}
                          </em>
                        )}
                      </button>
                    ))}
                  </div>
                  {pickedItem && !isWearable(pickedItem, owned) && pickedItem.earned && (
                    <div ref={lockedLine} className="sa-wardrobe-buy">
                      <p>Trying it on is free. {earnedHint(pickedItem.id) ?? "It can't be bought."}</p>
                    </div>
                  )}
                  {pickedItem && !isWearable(pickedItem, owned) && !pickedItem.earned && (
                    <div ref={lockedLine} className="sa-wardrobe-buy">
                      <p>
                        Trying it on is free. Buy the {pickedItem.label} for {pickedItem.price?.toLocaleString()} Gold to keep it.
                        {earnedHint(pickedItem.id) ? ` Or: ${earnedHint(pickedItem.id)}` : null}
                      </p>
                      <button
                        type="button"
                        className="sa-cta"
                        disabled={busy || gold < (pickedItem.price ?? 0)}
                        onClick={(event) => {
                          if (pressedTwice(pickedItem.id, event.timeStamp)) void run(() => onBuy(pickedItem.id));
                        }}
                      >
                        {gold < (pickedItem.price ?? 0)
                          ? `Needs ${pickedItem.price?.toLocaleString()} Gold`
                          : armed === pickedItem.id
                            ? `Tap again to pay ${pickedItem.price?.toLocaleString()} Gold`
                            : `Buy · ${pickedItem.price?.toLocaleString()} Gold`}
                      </button>
                    </div>
                  )}
                </>
              )}

              {tab === "outfits" && (
                <ol className="sa-wardrobe-outfits">
                  {state.outfits.map((outfit, index) => (
                    <li key={index}>
                      <strong>{outfit && <Thumbnail look={outfit} render={renderPreview} />}Outfit {index + 1}</strong>
                      {outfit ? (
                        <>
                          <button
                            type="button"
                            className="sa-cta"
                            disabled={busy}
                            onClick={() => {
                              setLook(outfit);
                              setArmed(null);
                            }}
                          >
                            Try on
                          </button>
                          <button
                            type="button"
                            className="sa-wardrobe-link"
                            disabled={busy}
                            onClick={(event) => {
                              if (pressedTwice(`clear:${index}`, event.timeStamp)) void run(() => onSaveOutfit(index, null));
                            }}
                          >
                            {armed === `clear:${index}` ? "Tap again to clear" : "Clear"}
                          </button>
                        </>
                      ) : (
                        <span className="sa-wardrobe-empty">Empty</span>
                      )}
                      <button
                        type="button"
                        className="sa-wardrobe-link"
                        disabled={busy || unowned.length > 0 || (outfit !== null && sameLook(outfit, look))}
                        onClick={(event) => {
                          // Only an outfit that would be lost asks twice.
                          if (outfit === null || pressedTwice(`replace:${index}`, event.timeStamp)) void run(() => onSaveOutfit(index, look));
                        }}
                      >
                        {armed === `replace:${index}` ? "Tap again to replace" : "Save this look here"}
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>

        {note && (
          <p className="sa-wardrobe-note" role="alert">
            {note}
          </p>
        )}
        <footer className="sa-wardrobe-foot">
          {!first && <button type="button" className="sa-wardrobe-link" disabled={busy} onClick={onClose}>Cancel</button>}
          {!sameLook(look, state.look) && (
            <button type="button" className="sa-wardrobe-link" disabled={busy} onClick={() => setLook(state.look)}>
              Undo changes
            </button>
          )}
          {first && note && (
            // A save that will not go through must not trap a new player on this sheet.
            <button type="button" className="sa-wardrobe-link" onClick={onClose}>
              Skip for now
            </button>
          )}
          <button
            type="button"
            className="sa-cta"
            disabled={busy || unowned.length > 0 || (!first && sameLook(look, state.look))}
            onClick={() => void run(() => onSave(look), onClose)}
          >
            {busy ? "Saving…" : first ? "Start farming" : "Apply changes"}
          </button>
        </footer>
      </div>
    </div>
  );
}
