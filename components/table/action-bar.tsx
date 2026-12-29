"use client";

import { useState } from "react";
import { useFuse, useFuseDigit } from "./use-fuse";
import clsx from "clsx";
import { Check, FoldVertical } from "lucide-react";
import type { GameSnapshot, PlayerAction, PreActionType } from "@/lib/game/types";
import { isSeatRebuyEligible } from "@/lib/game/rebuy";
import { TIER_CONFIG } from "@/lib/game/tiers";
import { backstopState } from "@/lib/profile/backstop";
import type { PlayerProfile } from "@/lib/profile/types";
import { BuyInModal } from "@/components/lobby/buy-in-modal";
import { GoldShortfallHint } from "@/components/shared/gold-shortfall-hint";
import { WinCelebration } from "@/components/celebration/win-celebration";

function TurnProgressBar({
  startedAt,
  deadlineAt,
}: {
  startedAt: string | null;
  deadlineAt: string | null;
}) {
  const fuseRef = useFuse(startedAt, deadlineAt);
  return (
    <div className="turn-progress-track" ref={fuseRef as React.RefObject<HTMLDivElement>}>
      <div className="turn-progress-fill" />
    </div>
  );
}

function NextHandCountdown({ deadlineAt }: { deadlineAt: string }) {
  const ref = useFuseDigit(null, deadlineAt);
  return <span ref={ref as React.RefObject<HTMLSpanElement>} aria-hidden />;
}

export function ActionBar({
  game,
  pending,
  onAction,
  onLeave,
  profile,
  onClaimBackstop,
  armedPreAction,
  onArmPreAction,
}: {
  game: GameSnapshot;
  pending: boolean;
  onAction: (action: PlayerAction) => void;
  onLeave: () => void;
  profile: PlayerProfile | null;
  onClaimBackstop: () => void;
  armedPreAction: PreActionType | null;
  onArmPreAction: (next: PreActionType | null) => void;
}) {
  const legal = game.legalActions;
  const mySeat = game.seats.find((seat) => seat.isMine);
  const [showRebuyModal, setShowRebuyModal] = useState(false);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [raiseTo, setRaiseTo] = useState(legal?.minRaiseTo ?? 0);
  const [pressedAction, setPressedAction] = useState<PlayerAction["type"] | null>(null);

  const turnKey = legal
    ? `${game.id}:${game.handNumber}:${game.street}:${game.turnStartedAt ?? ""}`
    : null;
  const [trackedTurnKey, setTrackedTurnKey] = useState(turnKey);
  if (trackedTurnKey !== turnKey) {
    setTrackedTurnKey(turnKey);
    setRaiseOpen(false);
    if (legal) setRaiseTo(legal.minRaiseTo);
  }

  const potPreset = (fraction: number) => {
    if (!legal) return 0;
    const target = Math.round(game.pot * fraction);
    return Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, target));
  };

  const dispatch = (action: PlayerAction) => {
    onAction(action);
    setRaiseOpen(false);
    setPressedAction(action.type);
    window.setTimeout(() => setPressedAction((current) => (current === action.type ? null : current)), 150);
  };

  const zeroStack = game.isSeated && mySeat?.stack === 0;
  const rebuyEligible = !mySeat || isSeatRebuyEligible(game.status, mySeat.status);
  const busted = zeroStack && rebuyEligible;
  const bustedWaiting = zeroStack && !rebuyEligible;
  if (!busted && showRebuyModal) setShowRebuyModal(false);

  if (bustedWaiting) {
    return (
      <div className="action-bar">
        <div className="action-slot-status">
          <span className="action-kicker">All in</span>
          <strong>
            {game.tournament
              ? "Your last chips are in — the hand plays out before you're eliminated or stay alive."
              : "Your last chips are in — the hand plays out before you can rebuy."}
          </strong>
        </div>
      </div>
    );
  }

  if (busted && game.tournament) {
    return (
      <div className="action-bar">
        <div className="action-slot-status">
          <span className="action-kicker">Eliminated</span>
          <strong>You&rsquo;re out of chips. This Sit &amp; Go plays on without you.</strong>
        </div>
        <div className="action-slot-controls">
          <button className="primary-action action-slot-wide" onClick={onLeave}>Return to lobby</button>
        </div>
      </div>
    );
  }

  if (busted && game.tournament) {
    return (
      <div className="action-bar">
        <div className="action-slot-status">
          <span className="action-kicker">Match lost</span>
          <strong>You’re out of chips. Your opponent takes the pot.</strong>
        </div>
        <div className="action-slot-controls">
          <button className="primary-action action-slot-wide" onClick={onLeave}>Return to lobby</button>
        </div>
      </div>
    );
  }

  if (busted) {
    // Whether a rebuy is reachable right now. Unlimited Gold always is;
    // otherwise it takes this table's minimum buy-in.
    const canRebuyWithGold = Boolean(profile?.unlimitedGold)
      || (profile?.goldBalance ?? 0) >= TIER_CONFIG[game.tier].minBuyIn;
    const backstop = backstopState(profile, new Date(), TIER_CONFIG[game.tier].minBuyIn);
    return (
      <div className="action-bar">
        <div className="action-slot-status">
          <span className="action-kicker">Stack exhausted</span>
          <strong>
            {backstop === "ready"
              ? "You’re sat out until you rebuy. Claim a top-up to get right back in."
              : "You’re sat out until you rebuy. The table plays on without you — take your time."}
          </strong>
        </div>
        <div className="action-slot-controls">
          {canRebuyWithGold ? (
            <button
              className="primary-action action-slot-wide"
              disabled={pending}
              onClick={() => setShowRebuyModal(true)}
            >
              Rebuy
            </button>
          ) : backstop === "ready" ? (
            <button
              className="primary-action action-slot-wide"
              disabled={pending}
              onClick={onClaimBackstop}
            >
              Claim a top-up
            </button>
          ) : (
            <button className="primary-action action-slot-wide" onClick={onLeave}>Return to lobby</button>
          )}
          {!canRebuyWithGold && backstop !== "ready" && (
            <GoldShortfallHint needed={TIER_CONFIG[game.tier].minBuyIn} />
          )}
        </div>
        {showRebuyModal && (
          <BuyInModal
            title="Rebuy"
            description={`Buy back in at this table's ${TIER_CONFIG[game.tier].label} stakes.`}
            goldBalance={profile?.goldBalance ?? 0}
            unlimitedGold={profile?.unlimitedGold ?? false}
            lockedTier={game.tier}
            confirmLabel="Rebuy"
            pending={pending}
            onClose={() => setShowRebuyModal(false)}
            onConfirm={(_tier, buyIn) => onAction({ type: "rebuy", amount: buyIn })}
          />
        )}
      </div>
    );
  }

  if (game.status === "complete") {
    const otherBustedSeat = game.seats.find((seat) => seat.isHuman && !seat.isMine && seat.stack === 0) ?? null;
    const tournamentWon = Boolean(game.tournament) && game.isSeated && otherBustedSeat !== null;
    const tableIsDone = tournamentWon || (game.isSeated && !game.nextHandAt);
    const tournamentNetWinnings = game.tournament
      ? game.tournament.entryFee * (game.seats.length - 1)
      : 0;
    return (
      <div className="action-bar">
        <WinCelebration active={tournamentWon} amount={tournamentNetWinnings} />
        <div className="action-slot-status">
          <span className="action-kicker">
            {!game.isSeated ? "Seat closed" : tournamentWon ? "Match won" : tableIsDone ? "Table finished" : "Hand complete"}
            {game.isSeated && !tableIsDone && game.nextHandAt && (
              <> · <NextHandCountdown deadlineAt={game.nextHandAt} />s</>
            )}
          </span>
          <strong>
            {!game.isSeated
              ? "You’re out of chips. Start a fresh table when you’re ready."
              : tournamentWon
                ? "You won the match!"
                : otherBustedSeat
                  ? `${otherBustedSeat.name} is sat out — the table deals on without them.`
                  : game.message}
          </strong>
        </div>
        <div className="action-slot-controls">
          {(!game.isSeated || tableIsDone) && (
            <button className="primary-action action-slot-wide" onClick={onLeave}>Return to lobby</button>
          )}
        </div>
      </div>
    );
  }

  if (game.isSeated && mySeat?.status === "out") {
    return (
      <div className="action-bar">
        <div className="action-slot-status">
          <span className="action-kicker">Sat out</span>
          <strong>You’re in for the next hand — sit tight while this one finishes.</strong>
        </div>
      </div>
    );
  }

  const myTurn = Boolean(legal);
  const passiveIsCall = Boolean(legal?.canCall);
  const canPreAct = game.isSeated;
  // The first chips in on a street are a bet; only answering one is a raise.
  const opening = game.currentBet === 0;
  const cancelRaise = (
    <button type="button" className="raise-drawer-cancel" onClick={() => setRaiseOpen(false)}>Cancel</button>
  );

  return (
    <div className={clsx("action-bar", myTurn && "action-bar-your-turn")} data-tour="action-bar">
      <div data-tour="turn-timer">
        <TurnProgressBar
          startedAt={myTurn ? game.turnStartedAt : null}
          deadlineAt={myTurn ? game.turnDeadlineAt : null}
        />
      </div>

      <div className="action-slot-controls">
        <button
          className={clsx(
            "action-button-fold",
            pressedAction === "fold" && "action-pressed",
            !myTurn && armedPreAction === "fold" && "action-armed",
          )}
          disabled={myTurn ? !legal?.canFold || pending : pending || !canPreAct}
          onClick={() => {
            if (myTurn) { dispatch({ type: "fold" }); return; }
            onArmPreAction(armedPreAction === "fold" ? null : "fold");
          }}
        >
          <span className="action-button-label">
            <FoldVertical size={16} /> Fold
          </span>
        </button>

        <button
          className={clsx(
            (myTurn ? passiveIsCall : armedPreAction === "call") ? "action-button-call" : "action-button-check",
            (pressedAction === "call" || pressedAction === "check") && "action-pressed",
            !myTurn && (armedPreAction === "check" || armedPreAction === "call") && "action-armed",
          )}
          disabled={myTurn ? !(legal?.canCheck || legal?.canCall) || pending : pending || !canPreAct}
          onClick={() => {
            if (myTurn) { dispatch({ type: passiveIsCall ? "call" : "check" }); return; }
            onArmPreAction(
              armedPreAction === "check" ? "call" : armedPreAction === "call" ? null : "check",
            );
          }}
        >
          <span className="action-button-label">
            {myTurn
              ? (passiveIsCall
                ? <>Call <strong>{legal?.callAmount?.toLocaleString()}</strong></>
                : <><Check size={17} /> Check</>)
              : (armedPreAction === "call"
                ? <>Call any</>
                : <><Check size={17} /> Check</>)}
          </span>
        </button>

        <button
          className={clsx("action-button-raise", raiseOpen && "action-open")}
          disabled={!(legal?.canRaise || legal?.canAllIn) || pending}
          aria-expanded={raiseOpen}
          onClick={() => setRaiseOpen((open) => !open)}
        >
          {raiseOpen ? "Cancel" : !legal?.canRaise ? "All in" : opening ? "Bet" : "Raise"}
        </button>
      </div>

      {raiseOpen && legal && (
        <div className="raise-drawer" role="group" aria-label={opening ? "Choose a bet" : "Choose a raise amount"}>
          {!legal.canRaise && (
            <div className="raise-drawer-row">
              <span className="raise-drawer-label">All in for</span>
              <strong className="raise-drawer-amount">{legal.maxRaiseTo.toLocaleString()}</strong>
              {cancelRaise}
              <button
                type="button"
                className="primary-action raise-drawer-confirm"
                disabled={pending}
                onClick={() => dispatch({ type: "all-in" })}
              >
                Confirm all in
              </button>
            </div>
          )}
          {legal.canRaise && (
          <div className="raise-drawer-row">
            <span className="raise-drawer-label">{opening ? "Bet" : "Raise to"}</span>
            <strong className="raise-drawer-amount">{raiseTo.toLocaleString()}</strong>
            <span className="raise-drawer-behind">
              Behind <b>{Math.max(0, (mySeat?.stack ?? 0) - (raiseTo - (mySeat?.streetBet ?? 0))).toLocaleString()}</b>
            </span>
            <input
              aria-label={opening ? "Bet amount" : "Raise amount"}
              type="range"
              min={legal.minRaiseTo}
              max={legal.maxRaiseTo}
              step={game.bigBlind}
              value={raiseTo}
              onChange={(event) => setRaiseTo(Number(event.target.value))}
            />
          </div>
          )}
          {legal.canRaise && (
          <div className="raise-drawer-presets">
            <button type="button" onClick={() => setRaiseTo(legal.minRaiseTo)}>Min</button>
            <button type="button" onClick={() => setRaiseTo(potPreset(0.5))}>½ Pot</button>
            <button type="button" onClick={() => setRaiseTo(potPreset(0.75))}>¾ Pot</button>
            <button type="button" onClick={() => setRaiseTo(potPreset(1))}>Pot</button>
            <button type="button" className="allin-preset" onClick={() => setRaiseTo(legal.maxRaiseTo)}>All in</button>
            {cancelRaise}
            <button
              type="button"
              className="primary-action raise-drawer-confirm"
              disabled={pending}
              onClick={() => dispatch({ type: "raise", amount: raiseTo })}
            >
              {opening ? "Bet" : "Raise to"} {raiseTo.toLocaleString()}
            </button>
          </div>
          )}
        </div>
      )}
    </div>
  );
}
