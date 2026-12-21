"use client";

import { isSpeaker } from "@/lib/stackacres/speech";
import { useEffect, useRef } from "react";
import {
  KEEPSAKE_CATALOGUE,
  giftPreference,
  isGiftableItem,
  type GiftOutcome,
  type KeepsakeId,
  type NpcId,
  type StackAcresFriendshipView,
} from "@/lib/stackacres/friendship";
import { machineItemIcon, machineItemLabel, type MachineItemId } from "@/lib/stackacres/machine-items";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import { StackAcresSpeech } from "./stackacres-speech";

/**
 * The gift card, in two phases: a "greeting" line, then a "result" of what
 * the gift did. Talking earns nothing; only a gift moves friendship.
 *
 * "greeting" -- one of the person's opening lines, then a row per
 * processing-track item the player currently holds at least one of, each
 * tappable to send that exact gift immediately (no separate confirm step).
 *
 * "result" -- shown once a gift answers. Leads with what THIS
 * one did (points earned, or the day-gate/insufficient-item refusal line),
 * then a keepsake-grant line only when one was just earned, then the
 * ongoing standing (title, progress to the next rung, keepsakes held) so a
 * repeat visit is never just a blank restatement of the picker.
 */

export interface StackAcresFriendshipDialogueProps {
  npc: NpcId;
  npcLabel: string;
  inventory: StackAcresInventory;
  friendship: StackAcresFriendshipView;
  result:
    | { phase: "greeting"; line: string }
    | {
        phase: "result";
        outcome: GiftOutcome | "insufficient-item";
        points: number;
        grantedKeepsake: KeepsakeId | null;
      };
  busy: boolean;
  /** Ray only: hiring and letting go of the hand. Absent when there is nothing to offer. */
  hand?: { hired: boolean; name: string; wage: number; busy: boolean; onHire: () => void; onDismiss: () => void };
  onGift: (item: MachineItemId) => void;
  onClose: () => void;
}

function friendshipProgressLine(friendship: StackAcresFriendshipView, npcLabel: string): string {
  if (!friendship.hasLadder) return `${friendship.points} friendship ${friendship.points === 1 ? "point" : "points"} with ${npcLabel}.`;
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
    const timer = window.setTimeout(() => firstRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const heldItems = (Object.keys(inventory) as MachineItemId[]).filter(
    (item) => isGiftableItem(item) && (inventory[item] ?? 0) > 0,
  );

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
                          {machineItemLabel(item, inventory[item] ?? 0)}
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
            <div className="sa-gift-dialogue-actions" data-testid="sa-hire-hand">
              {hand.hired ? (
                <button type="button" className="sa-gift-dialogue-no" disabled={hand.busy} onClick={hand.onDismiss}>
                  Let {hand.name} go
                </button>
              ) : (
                <button type="button" className="sa-gift-dialogue-greet" disabled={hand.busy} onClick={hand.onHire}>
                  Hire a hand ({hand.wage} Gold a day)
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
                ? `You have already given ${npcLabel} something today. Come back tomorrow.`
                : result.outcome === "insufficient-item"
                  ? "That's already spent -- check what you're still holding."
                  : `${npcLabel} is glad to have it. ${friendship.points} points now.`
            }
            gesture={{ kind: result.outcome === "gifted" ? "nod" : "shake", nonce: 1 }}
          />
          {result.grantedKeepsake && (
            <p className="sa-gift-dialogue-keepsake">
              {KEEPSAKE_CATALOGUE[result.grantedKeepsake].icon} {npcLabel} gives you their{" "}
              {KEEPSAKE_CATALOGUE[result.grantedKeepsake].label} -- {KEEPSAKE_CATALOGUE[result.grantedKeepsake].blurb}
            </p>
          )}
          <p className="sa-gift-dialogue-progress">{friendshipProgressLine(friendship, npcLabel)}</p>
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
