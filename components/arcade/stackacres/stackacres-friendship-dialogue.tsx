"use client";

import { isSpeaker } from "@/lib/stackacres/speech";
import { useEffect, useRef } from "react";
import {
  KEEPSAKE_CATALOGUE,
  giftPoints,
  giftPreference,
  isGiftableItem,
  type GiftOutcome,
  type KeepsakeId,
  type NpcId,
  type StackAcresFriendshipView,
} from "@/lib/stackacres/friendship";
import { untilNextExchangeDay } from "@/lib/stackacres/exchange";
import { serverNow } from "@/lib/stackacres/server-clock";
import { closenessLine, grewCloser } from "@/lib/stackacres/closeness";
import { alreadyGifted, thanksFor } from "@/lib/stackacres/talk/gifts";
import { machineItemIcon, machineItemNoun, type MachineItemId } from "@/lib/stackacres/machine-items";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import { StackAcresSpeech } from "./stackacres-speech";
import { useEscape } from "./use-escape";

interface StackAcresFriendshipDialogueProps {
  npc: NpcId;
  npcLabel: string;
  inventory: StackAcresInventory;
  friendship: StackAcresFriendshipView;
  result:
    | { phase: "greeting"; line: string }
    | {
        phase: "result";
        item: MachineItemId;
        outcome: GiftOutcome | "insufficient-item";
        grantedKeepsake: KeepsakeId | null;
      };
  busy: boolean;
  hand?: { hired: boolean; name: string; wage: string; terms: readonly string[]; busy: boolean; onHire: () => void; onDismiss: () => void };
  onGift: (item: MachineItemId) => void;
  onClose: () => void;
}

function friendshipProgressLine(friendship: StackAcresFriendshipView, npcLabel: string): string {
  if (!friendship.hasLadder) return closenessLine(npcLabel, friendship.points);
  if (!friendship.nextRungTitle) return `Every keepsake ${npcLabel} keeps is now yours.`;
  const remaining = Math.max(0, friendship.nextRungPoints! - friendship.points);
  return remaining <= 0
    ? `${npcLabel} is ready to call you "${friendship.nextRungTitle}."`
    : `${remaining} more ${remaining === 1 ? "point" : "points"} until ${npcLabel} calls you "${friendship.nextRungTitle}."`;
}

export function StackAcresFriendshipDialogue({
  npc,
  npcLabel,
  inventory,
  friendship,
  result,
  busy,
  hand,
  onGift,
  onClose,
}: StackAcresFriendshipDialogueProps) {
  const firstRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => firstRef.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEscape(onClose);

  // What they would like best comes first, so the right gift is never below the fold.
  const heldItems = (Object.keys(inventory) as MachineItemId[])
    .filter((item) => isGiftableItem(item) && (inventory[item] ?? 0) > 0)
    .sort((a, b) => giftPoints(npc, b) - giftPoints(npc, a));

  const closer = result.phase === "result" && result.outcome === "gifted" && grewCloser(npc, result.item, friendship.points);

  return (
    <div className="sa-gift-dialogue-card" role="dialog" aria-label={`Talk to ${npcLabel}`}>
      <button type="button" className="sa-gift-dialogue-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      {result.phase === "greeting" ? (
        <>
          {result.line ? <StackAcresSpeech bare who={isSpeaker(npc) ? npc : undefined} name={npcLabel} line={result.line} /> : null}
          {heldItems.length === 0 ? (
            <p className="sa-gift-dialogue-prompt">
              Nothing on hand to give {npcLabel} right now.
            </p>
          ) : (
            <>
              <p className="sa-gift-dialogue-prompt">Give {npcLabel} something?</p>
              <ul className="sa-gift-dialogue-items">
                {heldItems.map((item) => {
                  const preference = giftPreference(npc, item);
                  return (
                    <li key={item}>
                      <button
                        type="button"
                        className="sa-gift-dialogue-item"
                        disabled={busy}
                        onClick={() => onGift(item)}
                      >
                        <span className="sa-gift-dialogue-item-badge" aria-hidden="true">
                          <StackAcresIcon name={machineItemIcon(item) as PainterName} size={22} />
                        </span>
                        <span className="sa-gift-dialogue-item-name">
                          {/* One is given. "200 Straw" on the button read as giving all two hundred. */}
                          {machineItemNoun(item, 1)}
                          <em> · you have {(inventory[item] ?? 0).toLocaleString()}</em>
                        </span>
                        <span className={`sa-gift-dialogue-item-pref is-${preference}`}>
                          {preference === "loved" ? "❤ Loved" : preference === "liked" ? "🙂 Liked" : ""}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {hand && (
            <div className="sa-gift-dialogue-terms">
              {hand.terms.map((line) => <p key={line}>{line}</p>)}
            </div>
          )}
          {hand && (
            <div className="sa-gift-dialogue-actions" data-testid="sa-hire-hand">
              {hand.hired ? (
                <button type="button" className="sa-gift-dialogue-no" disabled={hand.busy} onClick={hand.onDismiss}>
                  Let {hand.name} go
                </button>
              ) : (
                <button type="button" className="sa-gift-dialogue-greet" disabled={hand.busy} onClick={hand.onHire}>
                  Hire {hand.name} · {hand.wage}
                </button>
              )}
            </div>
          )}
          <div className="sa-gift-dialogue-actions">
            <button type="button" className="sa-gift-dialogue-no" ref={firstRef} onClick={onClose}>
              Not today
            </button>
          </div>
        </>
      ) : (
        <>
          <StackAcresSpeech
            bare
            who={isSpeaker(npc) ? npc : undefined}
            name={npcLabel}
            line={
              result.outcome === "already-gifted-today"
                ? `${alreadyGifted(npc)} Come back in ${untilNextExchangeDay(new Date(serverNow()))}.`
                : result.outcome === "insufficient-item"
                  ? "That's already gone. Check what you're still holding."
                  : thanksFor(npc, result.item, friendship.points)
            }
            gesture={{ kind: result.outcome === "gifted" ? "nod" : "shake", nonce: 1 }}
          />
          {result.grantedKeepsake && (
            <p className="sa-gift-dialogue-keepsake">
              {KEEPSAKE_CATALOGUE[result.grantedKeepsake].icon} {npcLabel} gives you their{" "}
              {KEEPSAKE_CATALOGUE[result.grantedKeepsake].label}. {KEEPSAKE_CATALOGUE[result.grantedKeepsake].blurb}
            </p>
          )}
          <p className={`sa-gift-dialogue-progress${closer ? " is-closer" : ""}`}>{friendshipProgressLine(friendship, npcLabel)}</p>
          {friendship.keepsakesHeld.length > 0 && (
            <p className="sa-gift-dialogue-keepsakes-held" aria-label="Keepsakes held">
              {friendship.keepsakesHeld.map((id) => (
                <span key={id} title={KEEPSAKE_CATALOGUE[id].label}>
                  {KEEPSAKE_CATALOGUE[id].icon}
                </span>
              ))}
            </p>
          )}
          <div className="sa-gift-dialogue-actions">
            <button type="button" className="sa-gift-dialogue-no" ref={firstRef} onClick={onClose}>
              Thanks
            </button>
          </div>
        </>
      )}
    </div>
  );
}
