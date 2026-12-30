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
import { newMarketDay } from "@/lib/stackacres/grocery-lines";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import type { Gesture } from "@/lib/stackacres/speech";
import { StackAcresSpeech } from "./stackacres-speech";
import type { FarmActionResult } from "./farm-action-result";
import { SwipeToPay } from "./swipe-to-pay";

type Step = "hello" | "price" | "loan" | "sold";

export function MarketOwnerSheet({
  gold,
  unlimitedGold,
  act,
  onClose,
}: {
  gold: number;
  unlimitedGold: boolean;
  act: (action: Action) => Promise<FarmActionResult>;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [step, setStep] = useState<Step>("hello");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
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
              <button type="button" className="sa-cta" onClick={() => go("price", OWNER_LINES.price)}>
                I farm just up the road. I want to buy the Market.
              </button>
              <button type="button" className="sa-market-owner-back" onClick={onClose}>
                Just looking
              </button>
            </div>
          )}

          {step === "price" && (
            <div className="sa-market-owner-choices">
              <p className="sa-grocery-note">
                It clears about {goldLabel(newMarketDay())} a real day as it stands, after wages. Stocking it with your own goods earns more.
              </p>
              {afford(MARKET_PRICE) ? (
                <SwipeToPay label={`Swipe to pay ${MARKET_PRICE.toLocaleString()} in cash`} busy={busy} onConfirm={() => void buy({ action: "market-buy", payment: "cash" })} />
              ) : (
                <button type="button" className="sa-cta" disabled>
                  Cash, {goldLabel(MARKET_PRICE)} (you have {goldLabel(gold)})
                </button>
              )}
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
                        aria-pressed={picked === down}
                        onClick={() => setPicked(down)}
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
              {picked !== null && afford(picked) && (
                <SwipeToPay
                  key={picked}
                  label={picked === 0 ? `Swipe to owe ${loanTerms(0).owed.toLocaleString()}` : `Swipe to pay ${picked.toLocaleString()} and owe ${loanTerms(picked).owed.toLocaleString()}`}
                  busy={busy}
                  onConfirm={() => void buy({ action: "market-buy", payment: "loan", down: picked })}
                />
              )}
              <p className="sa-grocery-note">{tillShareLabel()} of what each till pays out goes to the loan. The rest is yours, and there&apos;s no deadline. Paying early doesn&apos;t lower the interest.</p>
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
