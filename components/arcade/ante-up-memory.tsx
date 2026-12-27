"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { PlayingCard } from "@/components/table/playing-card";
import { FREE_PRACTICE, GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell } from "@/components/arcade/solo-ui";
import { StakePressureNote } from "@/components/arcade/stake-pressure-note";
import { useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { tapSound } from "@/lib/audio/ui-sounds";
import {
  MEMORY_PRESSURE_RULES,
  memoryStakeRules,
  wagerMultiplierForTurns,
  type AnteUpMemorySnapshot,
} from "@/lib/arcade/ante-up-memory";

export function AnteUpMemory() {
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const solo = useSoloAttempt<AnteUpMemorySnapshot>("/api/ante-up-memory");
  const { attempt, active, busy, move, play, sequence } = solo;

  const sendFlip = useCallback(
    async (index: number) => (await move({ action: "flip", index }))?.ok ?? false,
    [move],
  );
  const flips = useActionQueue<number>(sequence, sendFlip);

  const shown = useMemo(() => {
    const pending = new Set(flips.pending);
    const sweep = pending.size > 0 && (attempt?.revealed.length ?? 0) >= 2;
    return { pending, revealed: sweep ? [] : attempt?.revealed ?? [] };
  }, [attempt, flips.pending]);

  const pairsHeard = useRef(0);
  useEffect(() => {
    if (!attempt) {
      pairsHeard.current = 0;
      return;
    }
    const pairs = attempt.matched.length / 2;
    if (pairs === pairsHeard.current) return;
    const grew = pairs > pairsHeard.current;
    pairsHeard.current = pairs;
    if (grew) play(pairs === attempt.pairs ? "win" : "clear");
  }, [attempt, play]);

  const flip = (index: number) => {
    if (!attempt || !active) return;
    if (attempt.matched.includes(index) || shown.revealed.includes(index) || shown.pending.has(index)) return;
    flips.push(index);
  };

  const lobbyRules = memoryStakeRules(wager);
  const turnsLeft = attempt ? Math.max(0, attempt.maxTurns - attempt.turns) : lobbyRules.maxTurns;
  const ranOutOfTurns = attempt !== null && attempt.status === "lost" && attempt.turns >= attempt.maxTurns;
  const projectedPayout = attempt && active
    ? Math.round(attempt.wager * wagerMultiplierForTurns(attempt.turns, attempt.rungs))
    : attempt?.payout ?? 0;

  return (
    <SoloShell
      solo={solo}
      helpTitle="Memory Match"
      help={
        <>
          <p>
            Flip tiles two at a time to find every matching pair. Wager Gold or play free,
            any time — there&apos;s no daily board to gate here, so a fresh layout deals on every
            attempt.
          </p>
          <p>
            Clear all eight pairs within {memoryStakeRules(0).maxTurns} turns to win and cash out;
            run past that cap, or give up early, and the wager is gone. Speed is what pays: a
            fast clear multiplies the wager, a slow one can pay back less than you staked, so
            clearing the board isn&apos;t by itself a profit.
          </p>
          <p>
            Bigger wagers deal bigger boards: 10 pairs from 10,000 Gold, 12 from 100,000 and 15
            from 1,000,000, each with more turns to match. On the 15-pair board aces and kings
            come as a black pair and a red pair, so the colour has to match as well as the rank.
          </p>
        </>
      }
    >
      {!attempt ? (
        <SoloLobby
          solo={solo}
          title="Memory Match, against yourself"
          blurb={
            <>
              Wager on your own memory. Clear all {lobbyRules.pairs} pairs by turn {lobbyRules.maxTurns}{" "}
              and cash out -- the fewer turns it takes, the more it pays.
            </>
          }
          wager={wager}
          onWager={setWager}
          free={FREE_PRACTICE}
          staked={`Clear the board inside ${lobbyRules.maxTurns} turns. Speed is what pays: a fast clear multiplies the wager, a slow one returns less than you staked, and running past the cap loses it outright.`}
          afterVerdict={<StakePressureNote wager={wager} rules={MEMORY_PRESSURE_RULES} />}
          onStart={() => solo.start({ wager })}
        />
      ) : (
        <div className="duel-match ante-match">
          <div className="duel-scoreline ante-scoreline">
            <span className="ante-clock" aria-live="polite">
              {active ? `${turnsLeft} turn${turnsLeft === 1 ? "" : "s"} left` : `${attempt.turns} turns taken`}
            </span>
            <SoloPot wager={attempt.wager} payout={projectedPayout} />
          </div>

          <div className="mm-grid" style={{ "--mm-columns": attempt.columns } as React.CSSProperties}>
            {attempt.board.map((card, index) => {
              const matched = attempt.matched.includes(index);
              const up = matched || shown.revealed.includes(index);
              const pending = shown.pending.has(index);
              return (
                <button
                  key={index}
                  type="button"
                  className={clsx("mm-tile", up && "mm-tile-up", matched && "mm-tile-matched", pending && "mm-tile-pending")}
                  disabled={busy || up || pending || !active}
                  aria-label={up && card ? `${card.rank} of ${card.suit}` : "Face-down card"}
                  onClick={() => { tapSound(); flip(index); }}
                >
                  <PlayingCard card={up ? card : null} back={solo.profile?.equipped.cardBack} />
                </button>
              );
            })}
          </div>

          {solo.settled ? (
            <SoloResult
              round={attempt}
              won="You cleared it"
              lost={ranOutOfTurns ? "Ran out of turns" : "Gave up"}
              detail={<>{attempt.turns} {attempt.turns === 1 ? "turn" : "turns"}</>}
              onPlayAgain={() => solo.setAttempt(null)}
            />
          ) : (
            <GiveUp disabled={busy} onClick={() => { if (solo.resign()) flips.clear(); }} />
          )}
        </div>
      )}
    </SoloShell>
  );
}
