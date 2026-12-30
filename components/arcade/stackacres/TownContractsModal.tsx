"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Coins, Lock, ScrollText, Sparkles } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { INSTITUTION_LABELS, supplyInstitutionOf, type CommunitySupply, type FilledSupply } from "@/lib/stackacres/institutions";
import type { RevivalStages } from "@/lib/stackacres/revival";
import {
  CONTRACT_PASS_MARK_KEY,
  contractBoardRows,
  contractProgress,
  isPostedRung,
  parseContractPassMark,
  passSpentOnOrder,
  type ContractDef,
  type ContractPassMark,
  type StackAcresContractRow,
} from "@/lib/stackacres/contracts";
import { stackacresExchangeDay, untilNextExchangeDay } from "@/lib/stackacres/exchange";
import { serverNow } from "@/lib/stackacres/server-clock";
import { whereToGet } from "@/lib/stackacres/resource-guide";
import {
  inventoryQuantity,
  removeFromInventory,
  type StackAcresInventory,
} from "@/lib/stackacres/inventory";
import {
  machineItemIcon,
  machineItemLabel,
  machineItemNoun,
  machineItemSellPrice,
  type MachineItemId,
} from "@/lib/stackacres/machine-items";
import {
  crossedInfluenceTier,
  influenceTier,
  nextInfluenceTier,
  type InfluenceTierDef,
} from "@/lib/stackacres/influence-tiers";
import { townFavorSound } from "@/lib/audio/stackacres-sfx";
import { ContractPayout } from "./contract-payout";
import { SupplyReceipt } from "./supply-receipt";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import { SheetScrim, contain } from "./sheet-scrim";
import type { FarmActionResult } from "./farm-action-result";
import { ActionNote } from "./action-note";

interface ContractRequirement {
  readonly item: MachineItemId;
  readonly required: number;
  readonly held: number;
}

interface ContractReward {
  readonly kind: "gold" | "influence";
  readonly amount: number;
}

type ContractStatus = "posted" | "offered";

interface Contract {
  /** Never sent anywhere: the route derives the contract from the session, so a client cannot name what it settles. */
  readonly id: string;
  readonly title: string;
  readonly status: ContractStatus;
  readonly requirements: readonly ContractRequirement[];
  readonly rewards: readonly ContractReward[];
  readonly ready: boolean;
}

interface TownContractsModalProps {
  inventory: StackAcresInventory;
  contract: StackAcresContractRow | null;
  community: CommunitySupply;
  revival: RevivalStages;
  influence: number;
  busy: boolean;
  onSettle: (contractId: string) => Promise<FarmActionResult>;
  onRequest: () => Promise<FarmActionResult>;
  onPass: (contractId: string) => Promise<FarmActionResult>;
  onClose: () => void;
}

type Note =
  | { tone: "paid"; delivery: FilledSupply; reward: { gold: number; influence: number; upkeep?: number } }
  | { tone: "refused" | "pending"; text: string };

type Payout = {
  readonly contractId: string;
  readonly gold: number;
  readonly influence: number;
  readonly nonce: number;
};

type RungUp = {
  readonly tier: InfluenceTierDef;
  readonly nonce: number;
};

const RUNG_UP_HOLD_MS = 6_000;

function rungKey(def: ContractDef): string {
  return `${def.item}-${def.quantity}`;
}

function rungTitle(def: ContractDef): string {
  return `${machineItemLabel(def.item, def.quantity)} for the ${INSTITUTION_LABELS[supplyInstitutionOf(def.item)]}`;
}

function rewardsOf(def: ContractDef): readonly ContractReward[] {
  const rewards: ContractReward[] = [];
  if (def.goldReward > 0) rewards.push({ kind: "gold", amount: def.goldReward });
  if (def.influenceReward > 0) rewards.push({ kind: "influence", amount: def.influenceReward });
  return rewards;
}

function readPassMark(): ContractPassMark | null {
  try {
    return parseContractPassMark(window.localStorage.getItem(CONTRACT_PASS_MARK_KEY));
  } catch {
    return null;
  }
}

export function TownContractsModal({
  inventory,
  contract: current,
  community,
  revival,
  influence,
  busy,
  onSettle,
  onRequest,
  onPass,
  onClose,
}: TownContractsModalProps) {
  const contract = current?.status === "open" ? current : null;
  /** The optimistic debit, kept as the lines applied, so a rollback removes exactly those and never touches stock that
   *  arrived meanwhile. */
  const [pending, setPending] = useState<readonly ContractRequirement[]>([]);
  const [settling, setSettling] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [payout, setPayout] = useState<Payout | null>(null);
  const [rungUp, setRungUp] = useState<RungUp | null>(null);
  /** The order a pass was just spent on. Whatever order shows after it came from today's pass. */
  const [passedFrom, setPassedFrom] = useState<string | null>(null);
  const [today] = useState(() => stackacresExchangeDay(new Date(serverNow())));
  const [passAgainIn] = useState(() => untilNextExchangeDay(new Date(serverNow())));
  const [passMark] = useState(readPassMark);
  const passSpent = contract !== null && (
    (passedFrom !== null && contract.id !== passedFrom) || passSpentOnOrder(passMark, contract.id, today)
  );

  // Kept past a reload, so the board still says the pass is spent instead of taking a tap to refuse it.
  useEffect(() => {
    if (passedFrom === null || contract === null || contract.id === passedFrom) return;
    try {
      window.localStorage.setItem(CONTRACT_PASS_MARK_KEY, JSON.stringify({ day: today, order: contract.id }));
    } catch {
    }
  }, [passedFrom, contract, today]);

  const closeAll = useCallback(() => onClose(), [onClose]);
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(closeAll, !settling);
  const sheet = useRef<HTMLElement>(null);

  // The posted row disappears after delivery. A scrolled sheet can otherwise skip the entire receipt.
  useLayoutEffect(() => {
    if (note?.tone === "paid" && sheet.current) sheet.current.scrollTop = 0;
  }, [note]);

  const heldOf = useCallback(
    (item: MachineItemId): number => {
      const owed = pending.reduce(
        (total, line) => (line.item === item ? total + line.required : total),
        0,
      );
      return Math.max(0, inventoryQuantity(inventory, item) - owed);
    },
    [inventory, pending],
  );

  const board = useMemo<readonly Contract[]>(
    () =>
      contractBoardRows(contract).map((def) => {
        const posted = isPostedRung(contract, def);
        const requirements: readonly ContractRequirement[] = [
          { item: def.item, required: def.quantity, held: heldOf(def.item) },
        ];
        return {
          id: posted && contract ? contract.id : rungKey(def),
          title: rungTitle(def),
          status: posted ? "posted" : "offered",
          requirements,
          rewards: rewardsOf(def),
          ready: posted && requirements.every((line) => line.held >= line.required),
        } satisfies Contract;
      }),
    [contract, heldOf],
  );

  const rollback = useCallback((applied: readonly ContractRequirement[]) => {
    if (applied.length === 0) return;
    setPending((current) => {
      const next = [...current];
      for (let i = applied.length - 1; i >= 0; i -= 1) {
        const at = next.lastIndexOf(applied[i]);
        if (at >= 0) next.splice(at, 1);
      }
      return next;
    });
  }, []);

  /** Debit first, ask second. A short shelf, a refusal and a failed request all end in the same rollback. */
  const handleSettleContract = useCallback(
    async (target: Contract): Promise<void> => {
      if (busy || settling || target.status !== "posted") return;

      setNote(null);
      setPayout(null);
      setSettling(true);
      const applied: ContractRequirement[] = [];
      try {
        let working: StackAcresInventory = inventory;
        for (const requirement of target.requirements) {
          const next = removeFromInventory(working, requirement.item, requirement.required);
          if (next === null) {
            rollback(applied);
            setNote({
              tone: "refused",
              text: `This contract needs ${machineItemLabel(requirement.item, requirement.required)}.`,
            });
            return;
          }
          working = next;
          applied.push(requirement);
          setPending((current) => [...current, requirement]);
        }

        const result = await onSettle(target.id);
        rollback(applied);
        if (!result.ok) {
          setNote({ tone: "refused", text: result.message });
          return;
        }
        const reward = result.reward;
        if (!reward) {
          // A retry can return a fresh farm while the first request is still in flight.
          setNote(null);
          return;
        }
        const [line] = target.requirements;
        setNote({ tone: "paid", delivery: { item: line.item, quantity: line.required }, reward });
        setPayout({
          contractId: target.id,
          gold: reward.gold,
          influence: reward.influence,
          nonce: Date.now(),
        });
        // `influence` is still the total from before this settlement, so add the reward to it.
        const reached = crossedInfluenceTier(influence, influence + reward.influence);
        if (reached) {
          townFavorSound();
          setRungUp({ tier: reached, nonce: Date.now() });
        }
      } catch {
        rollback(applied);
        setNote({ tone: "refused", text: "That did not go through. Nothing was taken." });
      } finally {
        setSettling(false);
      }
    },
    [busy, settling, influence, inventory, onSettle, rollback],
  );

  useEffect(() => {
    if (!rungUp) return;
    const timer = window.setTimeout(() => setRungUp(null), RUNG_UP_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [rungUp]);

  const handleRequestContract = useCallback(async (): Promise<void> => {
    if (busy || settling) return;
    setNote({ tone: "pending", text: "Asking the town…" });
    setSettling(true);
    try {
      const result = await onRequest();
      if (!result.ok) setNote({ tone: "refused", text: result.message });
      else setNote(null);
    } catch {
      setNote({ tone: "refused", text: "The town did not answer. Try again in a moment." });
    } finally {
      setSettling(false);
    }
  }, [busy, settling, onRequest]);

  const handlePassContract = useCallback(async (): Promise<void> => {
    if (busy || settling || !contract) return;
    setNote({ tone: "pending", text: "Sending it back…" });
    setSettling(true);
    try {
      const passed = contract.id;
      const result = await onPass(passed);
      if (!result.ok) setNote({ tone: "refused", text: result.message });
      else {
        setNote(null);
        setPassedFrom(passed);
      }
    } catch {
      setNote({ tone: "refused", text: "The town did not answer. Try again in a moment." });
    } finally {
      setSettling(false);
    }
  }, [busy, settling, contract, onPass]);

  const working = busy || settling;

  return (
    <SheetScrim onBackdropMouseDown={onBackdropMouseDown}>
      <section
        ref={sheet}
        className="sa-sheet sa-contracts"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-contracts-title"
        onPointerDown={contain()}
        onPointerUp={contain()}
        onClick={contain()}
      >
        <header className="sa-sheet-head">
          <div>
            <p className="sa-clear-kicker">
              <ScrollText size={13} aria-hidden="true" /> What the town needs
            </p>
            <h2 id="sa-contracts-title">Supply Board</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="sa-sheet-close"
            onClick={contain(closeAll)}
          >
            Done
          </button>
        </header>

        {rungUp && (
          <p key={rungUp.nonce} className="sa-rung-up" role="status">
            <Sparkles size={16} aria-hidden="true" />
            <strong>{rungUp.tier.label}</strong>
            {/* Names only the three things the server discounts (tools, cutters, feed): the banner must not promise more than the till honours. */}
            <span>
              Tools, cutters and feed are now{" "}
              {rungUp.tier.discountBps / 100}% off.
            </span>
          </p>
        )}

        {note?.tone === "paid" ? (
          <SupplyReceipt delivery={note.delivery} reward={note.reward} community={community} revival={revival} />
        ) : note ? (
          <ActionNote note={note} />
        ) : !contract && !settling && community.lastDelivery ? (
          <SupplyReceipt delivery={community.lastDelivery} community={community} revival={revival} />
        ) : null}

        <ul className="sa-contracts-board">
          {board.map((entry) => (
            <li
              key={entry.id}
              className={clsx("sa-contract", {
                "is-posted": entry.status === "posted",
                "is-ready": entry.ready,
                "is-paid": payout?.contractId === entry.id,
              })}
            >
              {payout?.contractId === entry.id && (
                <ContractPayout
                  key={payout.nonce}
                  gold={payout.gold}
                  influence={payout.influence}
                />
              )}
              <div className="sa-contract-head">
                <h3>{entry.title}</h3>
                <span className="sa-contract-tag">
                  {entry.status === "posted" ? (
                    "Asked for now"
                  ) : (
                    <>
                      <Lock size={11} aria-hidden="true" /> Not asked for yet
                    </>
                  )}
                </span>
              </div>

              {entry.requirements.map((requirement) => {
                const filled = contractProgress(requirement.held, requirement.required);
                return (
                  <div className="sa-contract-req" key={`${entry.id}-${requirement.item}`}>
                    <StackAcresIcon
                      name={machineItemIcon(requirement.item) as PainterName}
                      size={22}
                    />
                    <span className="sa-contract-bar" aria-hidden="true">
                      <span style={{ transform: `scaleX(${filled})` }} />
                    </span>
                    <span className="sa-contract-count">
                      <strong>{requirement.held.toLocaleString()}</strong>
                      {" / "}
                      {requirement.required.toLocaleString()}
                    </span>
                    <span className="sa-sr">
                      {machineItemLabel(requirement.item, requirement.required)} needed,{" "}
                      {requirement.held.toLocaleString()} on the shelf
                    </span>
                  </div>
                );
              })}

              <ul className="sa-contract-rewards">
                {entry.rewards.map((reward) => (
                  <li key={reward.kind} className={`is-${reward.kind}`}>
                    {reward.kind === "gold" ? (
                      <Coins size={13} aria-hidden="true" />
                    ) : (
                      <Sparkles size={13} aria-hidden="true" />
                    )}
                    <strong>{reward.amount.toLocaleString()}</strong>
                    <span>{reward.kind === "gold" ? "Gold" : "Influence"}</span>
                  </li>
                ))}
              </ul>

              {entry.status === "posted" && contract && contract.goldReward > 0 && (
                <p className="sa-sheet-note">
                  Sold in town, the same goods bring about {(contract.quantity * machineItemSellPrice(contract.item)).toLocaleString()} Gold.
                </p>
              )}
              {entry.status === "posted" && contract?.item === "flour" && entry.ready && (
                <p className="sa-sheet-note">
                  {`After delivery · ${heldOf("flour") - contract.quantity} Flour left in the barn`}
                </p>
              )}
              {entry.status === "posted" && contract && !entry.ready && (
                <p className="sa-sheet-note">
                  {`Need ${(contract.quantity - heldOf(contract.item)).toLocaleString()} more ${machineItemNoun(contract.item, contract.quantity - heldOf(contract.item))}. `}
                  {contract.item === "flour" ? "Grind wheat in the Workshop." : whereToGet(contract.item)}
                </p>
              )}
              {entry.status === "posted" && (
                <button
                  type="button"
                  className="sa-cta"
                  disabled={working || !entry.ready}
                  onClick={contain(() => void handleSettleContract(entry))}
                >
                  {entry.ready ? (
                    <>
                      <Check size={16} aria-hidden="true" /> Deliver it
                    </>
                  ) : (
                    "Not enough yet"
                  )}
                </button>
              )}
            </li>
          ))}
        </ul>

        {contract === null && (
          <button
            type="button"
            className="sa-cta sa-contracts-ask"
            disabled={working}
            onClick={contain(() => void handleRequestContract())}
          >
            Ask the town for an order
          </button>
        )}

        {contract !== null && (
          <button
            type="button"
            className="sa-cta is-ghost sa-contracts-pass"
            disabled={working || passSpent}
            onClick={contain(() => void handlePassContract())}
          >
            {passSpent ? `Already passed one. You can pass again in ${passAgainIn}.` : "Pass on this one"}
          </button>
        )}

        <p className="sa-sheet-note">
          Delivered so far: {community.shelter.toLocaleString()} to the {INSTITUTION_LABELS.shelter},{" "}
          {community.grocery.toLocaleString()} to the {INSTITUTION_LABELS.grocery}.
        </p>

        <p className="sa-contracts-standing">
          <Sparkles size={15} aria-hidden="true" />
          <strong>{influence.toLocaleString()}</strong>
          <span>Town Influence earned</span>
        </p>

        {(() => {
          const tier = influenceTier(influence);
          const next = nextInfluenceTier(influence);
          return (
            <p className="sa-contracts-standing sa-town-favor">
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

        <p className="sa-sheet-note">
          A delivery pays in Gold and earns Town Influence, which lowers Ray&apos;s prices on tools,
          cutters and feed. One order is open at a time, and it keeps until you fill it. You can
          pass on one order each real day.
        </p>
      </section>
    </SheetScrim>
  );
}
