"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { FREE_PRACTICE, GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell } from "@/components/arcade/solo-ui";
import { useFlash, useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { clearSound, comboSound, tapSound } from "@/lib/audio/ui-sounds";
import {
  LIGHTS_OUT_BANDS,
  lightsOutBandFor,
  lightsOutLadder,
  toggleLightsOut,
  wagerMultiplierForMoves,
  type BrainLightsOutSnapshot,
} from "@/lib/arcade/brain-lights-out";

function pressureLine(pressure: 1 | 2 | 3): string {
  const band = LIGHTS_OUT_BANDS[pressure];
  const ladder = lightsOutLadder(band);
  return `${band.size}x${band.size} board scrambled by ${band.taps} taps. 3x needs a clear in ${band.taps} moves, and the cap is ${ladder[ladder.length - 1].maxMoves}.`;
}

const PRESSURE_RULES = { 1: [pressureLine(1)], 2: [pressureLine(2)], 3: [pressureLine(3)] };

export function BrainLightsOut() {
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const [wonPulse, setWonPulse] = useFlash(false, 500);
  const solo = useSoloAttempt<BrainLightsOutSnapshot>("/api/brain-lights-out", { place: "board" });
  const { attempt, active, busy, move, play, sequence, setError } = solo;

  const sendMove = useCallback(async (index: number): Promise<boolean> => {
    const reply = await move({ action: "tap", index });
    if (!reply) return false;
    if (reply.ok) return reply.attempt?.status === "active";
    // A finished board says so itself; any other refusal needs a reason.
    if (!reply.round || reply.round.status === "active") setError(reply.error ?? "That tap did not go through.");
    return false;
  }, [move, setError]);

  const { pending, push: enqueue } = useActionQueue<number>(sequence, sendMove);

  const movesHeard = useRef(0);
  useEffect(() => {
    if (!attempt) {
      movesHeard.current = 0;
      return;
    }
    if (attempt.moves === movesHeard.current) return;
    movesHeard.current = attempt.moves;
    play("card");
  }, [attempt, play]);

  const wonHeard = useRef<string | null>(null);
  useEffect(() => {
    if (!attempt) {
      wonHeard.current = null;
      return;
    }
    if (attempt.status !== "won" || wonHeard.current === attempt.id) return;
    wonHeard.current = attempt.id;
    if (attempt.moves <= attempt.par) comboSound(); else clearSound();
    setWonPulse(true);
  }, [attempt, setWonPulse]);

  const shownLights = attempt ? pending.reduce<boolean[]>((lights, index) => toggleLightsOut(lights, index), attempt.lights) : [];
  const shownMoves = (attempt?.moves ?? 0) + pending.length;
  const shownCleared = attempt !== null && shownLights.every((on) => !on);

  const tap = (index: number) => {
    if (!attempt || !active || busy || shownCleared || shownMoves >= attempt.maxMoves) return;
    tapSound();
    enqueue(index);
  };

  const lobbyLadder = lightsOutLadder(lightsOutBandFor(wager));
  const maxMoves = attempt?.maxMoves ?? lobbyLadder[lobbyLadder.length - 1].maxMoves;
  const movesLeft = Math.max(0, maxMoves - shownMoves);
  const ranOutOfMoves = attempt !== null && attempt.status === "lost" && attempt.moves >= attempt.maxMoves;
  const projectedPayout = attempt && active ? Math.round(attempt.wager * wagerMultiplierForMoves(shownMoves, attempt.ladder)) : attempt?.payout ?? 0;

  return (
    <SoloShell
      solo={solo}
      helpTitle="Lights Out"
      help={
        <>
          <p>
            Tapping a tile flips it and the tiles directly above, below, left and right of it. Turn
            every light off to clear the board. Every board dealt here can be solved.
          </p>
          <p>
            Wager Gold or play free, any time — there&apos;s no daily board to gate here, so a fresh
            layout deals on every attempt. Clear it within {maxMoves} moves to win and
            cash out; run past that cap, or give up early, and the wager is gone. Fewer moves pays more.
            Bigger wagers deal bigger boards.
          </p>
        </>
      }
    >
      {!attempt ? (
        <SoloLobby
          solo={solo}
          title="Lights Out, against yourself"
          blurb={
            <>
              Wager on your own logic. Clear the board before your {maxMoves}th move and
              cash out — the fewer moves it takes, the more it pays.
            </>
          }
          wager={wager}
          onWager={setWager}
          rules={PRESSURE_RULES}
          free={FREE_PRACTICE}
          staked={`Clear the board inside ${maxMoves} moves. Speed is what pays: a fast clear multiplies the wager, a slow one returns less than you staked, and running past the cap loses it outright.`}
          onStart={() => solo.start({ wager })}
        />
      ) : (
        <div className="duel-match ante-match">
          <div className="duel-scoreline ante-scoreline">
            <span className="ante-clock" aria-live="polite">
              {active ? `${movesLeft} move${movesLeft === 1 ? "" : "s"} left · par ${attempt.par}` : `${attempt.moves} moves taken`}
            </span>
            <SoloPot wager={attempt.wager} payout={projectedPayout} />
          </div>

          <div
            className={clsx("lo-grid", wonPulse && "lo-grid-won")}
            style={{ "--lo-size": attempt.size } as React.CSSProperties}
          >
            {shownLights.map((on, index) => (
              <button
                key={index}
                type="button"
                className={clsx("lo-tile", on && "lo-tile-on")}
                disabled={!active}
                aria-label={on ? "Light on" : "Light off"}
                onClick={() => tap(index)}
              />
            ))}
          </div>

          {solo.settled ? (
            <SoloResult
              round={attempt}
              won="Cleared it"
              lost={ranOutOfMoves ? "Ran out of moves" : "Gave up"}
              detail={<>{attempt.moves} {attempt.moves === 1 ? "move" : "moves"}</>}
              onPlayAgain={() => solo.setAttempt(null)}
            />
          ) : (
            <GiveUp disabled={busy || pending.length > 0} onClick={() => solo.resign()} />
          )}
        </div>
      )}
    </SoloShell>
  );
}
