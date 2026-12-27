"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell, type PressureRules } from "@/components/arcade/solo-ui";
import { useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import {
  BRAIN_STREAK_RULES,
  brainStreakLadder,
  brainStreakMaxMisses,
  streakMultiplierForScore,
  type BrainStreakGame,
  type BrainStreakSnapshot,
} from "@/lib/arcade/brain-streak";
import { stakePressure } from "@/lib/arcade/stake-pressure";
import { clearSound } from "@/lib/audio/ui-sounds";

interface BrainStreakRound {
  prompt: Record<string, unknown>;
  roundKey: number;
  submit: (given: string) => void;
  busy: boolean;
  disabled: boolean;
  verdict: { key: number; correct: boolean } | null;
}

const LEAVE_MESSAGE =
  "Your wager is still in play. Leaving won't give it up — come back to finish, or use Cash out to settle it now.";

const BrainStreakRoundContext = createContext<BrainStreakRound | null>(null);

export function useBrainStreakRound(): BrainStreakRound {
  const round = useContext(BrainStreakRoundContext);
  if (!round) throw new Error("useBrainStreakRound must be used inside a BrainStreak's slots.");
  return round;
}

export function useAnswerKeys(onKey: (key: string) => boolean) {
  const handler = useRef(onKey);
  useEffect(() => {
    handler.current = onKey;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (target?.closest("a, button") && !target.closest(".brain-controls, .wg-keyboard")) return;
      if (document.querySelector("[role='dialog']")) return;
      if (handler.current(event.key)) event.preventDefault();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
}

/** The shell the four streak games share. Sprint games have a deadline; survival games have no clock at all. */
export function BrainStreak({ gameId, title, heading = title, lobbyBlurb, help, scoreNoun, prompt, controls, pressureRules }: {
  gameId: BrainStreakGame;
  title: string;
  heading?: string;
  lobbyBlurb: string;
  help: ReactNode;
  scoreNoun: string;
  prompt: ReactNode;
  controls: ReactNode;
  pressureRules: PressureRules;
}) {
  const apiPath = `/api/brain-${gameId}`;
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const [verdict, setVerdict] = useState<BrainStreakRound["verdict"]>(null);
  const solo = useSoloAttempt<BrainStreakSnapshot>(apiPath, { place: "game", clock: "deadline", pollMs: 2000, tickMs: 250 });
  const { attempt, active, busy, now, refresh } = solo;

  // Settles the round as the clock hits zero instead of waiting for the next poll.
  const expiresAt = active ? attempt?.expiresAt ?? null : null;
  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setTimeout(() => void refresh(), Math.max(0, Date.parse(expiresAt) - Date.now()) + 150);
    return () => window.clearTimeout(timer);
  }, [expiresAt, refresh]);

  const scoreHeard = useRef(0);
  useEffect(() => {
    const score = attempt?.score ?? 0;
    if (score > scoreHeard.current) clearSound();
    scoreHeard.current = score;
  }, [attempt]);

  const msLeft = attempt?.expiresAt ? Math.max(0, Date.parse(attempt.expiresAt) - now) : null;
  const clockOut = active && msLeft === 0;

  const submit = (given: string) => {
    if (!attempt || solo.isSending() || !active || clockOut) return;
    void solo.send(`${apiPath}/actions`, { action: "answer", version: attempt.version, given }).then((reply) => {
      const next = reply?.ok ? reply.attempt : reply?.round;
      if (!next || next.id !== attempt.id || next.version === attempt.version) return;
      setVerdict({ key: next.version, correct: next.score > attempt.score });
    });
  };

  const pressure = stakePressure(wager);
  const ladder = attempt?.ladder ?? brainStreakLadder(BRAIN_STREAK_RULES[gameId], pressure);
  const climb = [...ladder].reverse();
  const maxMisses = attempt ? attempt.maxMisses : brainStreakMaxMisses(BRAIN_STREAK_RULES[gameId], pressure);

  if (!attempt) {
    return (
      <SoloShell solo={solo} leaveMessage={LEAVE_MESSAGE} helpTitle={title} help={help}>
        <SoloLobby
          solo={solo}
          title={heading}
          blurb={lobbyBlurb}
          wager={wager}
          onWager={setWager}
          rules={pressureRules}
          free="Free practice — no payout on a run, but there's no fun in that."
          staked={`Score under ${climb[0].min} and the wager is gone.`}
          afterVerdict={
            <ol className="brain-ladder" aria-label="Payouts">
              {climb.map((rung) => (
                <li key={rung.min}>
                  <span>{rung.min}+ {scoreNoun}</span>
                  <strong>
                    {rung.multiplier}×
                    {wager > 0 && <small> {Math.round(wager * rung.multiplier).toLocaleString()}</small>}
                  </strong>
                </li>
              ))}
            </ol>
          }
          dealing="Starting…"
          onStart={() => { if (solo.start({ wager })) setVerdict(null); }}
        />
      </SoloShell>
    );
  }

  const secondsLeft = msLeft === null ? null : Math.ceil(msLeft / 1000);
  const nextRung = climb.find((rung) => rung.min > attempt.score);
  const projectedPayout = Math.round(attempt.wager * streakMultiplierForScore(ladder, attempt.score));
  const missesLeft = maxMisses === null ? null : maxMisses - attempt.misses;

  return (
    <SoloShell solo={solo} leaveMessage={LEAVE_MESSAGE} helpTitle={title} help={help}>
      <div className="duel-match ante-match">
        <div className="duel-scoreline ante-scoreline">
          <span className={clsx("ante-clock", active && secondsLeft !== null && secondsLeft <= 10 && "brain-clock-low")}>
            {active && secondsLeft !== null ? `${secondsLeft}s` : `${attempt.score} ${scoreNoun}`}
          </span>
          <SoloPot wager={attempt.wager} payout={active ? projectedPayout : null} />
        </div>
        {active && attempt.expiresAt && msLeft !== null && (
          <div className="brain-timebar" aria-hidden="true">
            <span style={{ transform: `scaleX(${msLeft / (Date.parse(attempt.expiresAt) - Date.parse(attempt.startedAt))})` }} />
          </div>
        )}
        {active && (
          <p className="brain-progress" aria-live="polite">
            {attempt.expiresAt && <><strong>{attempt.score}</strong> {scoreNoun} · </>}
            {nextRung ? `${nextRung.min - attempt.score} more for ${nextRung.multiplier}×` : "Top payout reached"}
            {missesLeft !== null && ` · ${missesLeft} ${missesLeft === 1 ? "miss" : "misses"} left`}
          </p>
        )}

        {active ? (
          <BrainStreakRoundContext.Provider
            value={{ prompt: attempt.prompt, roundKey: attempt.version, submit, busy, disabled: clockOut, verdict }}
          >
            <div className="brain-prompt">{prompt}</div>
            <div className="brain-controls">{controls}</div>
            <GiveUp disabled={busy} onClick={() => solo.resign()}>
              {projectedPayout > 0 ? `Cash out ${projectedPayout.toLocaleString()}` : "Give up"}
            </GiveUp>
          </BrainStreakRoundContext.Provider>
        ) : (
          // A run is a win if it made money, whatever ended it.
          <SoloResult
            round={{ ...attempt, status: attempt.payout > attempt.wager ? "won" : "lost" }}
            won="Run over"
            lost="Run over"
            detail={
              <>
                {attempt.score} {scoreNoun}
                {missesLeft !== null && missesLeft <= 0 && " · out of misses"}
              </>
            }
            onPlayAgain={() => { setVerdict(null); solo.setAttempt(null); }}
          />
        )}
      </div>
    </SoloShell>
  );
}
