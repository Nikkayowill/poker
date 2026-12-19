"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Action } from "@/lib/stackacres/farm-actions";
import {
  DOWN_PAYMENT_CHOICES,
  MARKET_OWNER,
  MARKET_PRICE,
  OWNER_LINES,
  goldLabel,
  loanTerms,
  tillShareLabel,
} from "@/lib/stackacres/market-deal";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import type { Gesture } from "@/lib/stackacres/speech";
import { StackAcresSpeech } from "./stackacres-speech";
import type { ContractActionResult } from "./TownContractsModal";

type Step = "hello" | "price" | "loan" | "sold";

/**
 * The Market's owner, at the store, selling it (lib/stackacres/market-deal.ts). He greets you, you tell him you
 * farm nearby, he names the price, and you pay in cash or put something down and owe him the rest. The server
 * takes the Gold and hands over the store; nothing here is trusted but what the buttons ask for.
 */
export function MarketOwnerSheet({
  gold,
  unlimitedGold,
  act,
  onClose,
}: {
  gold: number;
  unlimitedGold: boolean;
  act: (action: Action) => Promise<ContractActionResult>;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [step, setStep] = useState<Step>("hello");
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [said, setSaid] = useState<string>(OWNER_LINES.hello);
  const [gesture, setGesture] = useState<{ kind: Gesture; nonce: number } | null>(null);

  const afford = (amount: number) => unlimitedGold || gold >= amount;

  const go = (next: Step, line: string) => {
    setRefused(null);
    setStep(next);
    setSaid(line);
  };

  const buy = async (action: Action) => {
    setBusy(true);
    setRefused(null);
    const result = await act(action);
    setBusy(false);
    // He nods on the sale and shakes his head when it falls through.
    setGesture({ kind: result.ok ? "nod" : "shake", nonce: Date.now() });
    if (result.ok) go("sold", OWNER_LINES.sold);
    else setRefused(result.message);
  };

  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card sa-market-owner" role="dialog" aria-modal="true" aria-label={MARKET_OWNER.name}>
        <header className="sa-store-head">
          <h2>{MARKET_OWNER.name}</h2>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel">
          <StackAcresSpeech who={MARKET_OWNER.id} name={MARKET_OWNER.name} line={said} gesture={gesture} />
          {refused && (
            <p className="sa-grocery-said is-bad" role="alert">
              {refused}
            </p>
          )}

          {step === "hello" && (
            <div className="sa-market-owner-choices">
              <button
                type="button"
                className="sa-cta"
                onClick={() => go("price", `${OWNER_LINES.introduce} ${OWNER_LINES.price}`)}
              >
                I farm just up the road. I want to buy the Market.
              </button>
              <button type="button" className="sa-market-owner-back" onClick={onClose}>
                Just looking
              </button>
            </div>
          )}

          {step === "price" && (
            <div className="sa-market-owner-choices">
              <button
                type="button"
                className="sa-cta"
                disabled={busy || !afford(MARKET_PRICE)}
                onClick={() => void buy({ action: "market-buy", payment: "cash" })}
              >
                {afford(MARKET_PRICE) ? `Cash, ${goldLabel(MARKET_PRICE)}` : `Cash, ${goldLabel(MARKET_PRICE)} (you have ${goldLabel(gold)})`}
              </button>
              <button type="button" className="sa-cta" disabled={busy} onClick={() => go("loan", OWNER_LINES.loan)}>
                A loan: pay you over time
              </button>
              <button type="button" className="sa-market-owner-back" onClick={() => go("hello", OWNER_LINES.short)}>
                Not today
              </button>
            </div>
          )}

          {step === "loan" && (
            <div className="sa-market-owner-choices">
              <ul className="sa-market-owner-terms">
                {DOWN_PAYMENT_CHOICES.map((down) => {
                  const terms = loanTerms(down);
                  return (
                    <li key={down}>
                      <button
                        type="button"
                        className="sa-market-owner-term"
                        disabled={busy || !afford(down)}
                        onClick={() => void buy({ action: "market-buy", payment: "loan", down })}
                      >
                        <strong>{down === 0 ? "Nothing down" : `${goldLabel(down)} down`}</strong>
                        <span>
                          Interest {Math.round(terms.rate * 1000) / 10}% on {goldLabel(terms.borrowed)}. You owe {goldLabel(terms.owed)}.
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="sa-grocery-note">{tillShareLabel()} of what each till pays out goes to the loan. The rest is yours, and you can pay it down any time.</p>
              <button type="button" className="sa-market-owner-back" onClick={() => go("price", OWNER_LINES.price)}>
                Back
              </button>
            </div>
          )}

          {step === "sold" && (
            <div className="sa-market-owner-choices">
              <button type="button" className="sa-cta" onClick={onClose}>
                Go see your Market
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
