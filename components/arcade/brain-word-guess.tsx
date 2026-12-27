"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { FREE_PRACTICE, GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell } from "@/components/arcade/solo-ui";
import { useFlash, useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { clearSound, comboSound, tapSound } from "@/lib/audio/ui-sounds";
import {
  WORD_GUESS_BANDS,
  wagerMultiplierForMisses,
  wordGuessMissCap,
  type BrainWordGuessSnapshot,
} from "@/lib/arcade/brain-word-guess";
import { stakePressure } from "@/lib/arcade/stake-pressure";
import { useAnswerKeys } from "./brain-streak";

function pressureLine(pressure: 1 | 2 | 3): string {
  const band = WORD_GUESS_BANDS[pressure];
  const gain = band.ladder.find((rung) => rung.multiplier > 1 && rung.multiplier < 2);
  return `${band.words} harder words in a row, sharing ${wordGuessMissCap(band.ladder)} misses. A profit needs ${gain?.maxMisses ?? 0} misses or fewer in total.`;
}

const PRESSURE_RULES = { 1: [pressureLine(1)], 2: [pressureLine(2)], 3: [pressureLine(3)] };
const ALPHABET = "abcdefghijklmnopqrstuvwxyz".split("");

const NO_SLOTS: readonly number[] = [];

export function BrainWordGuess() {
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const [popSlots, setPopSlots] = useFlash(NO_SLOTS, 420);
  const solo = useSoloAttempt<BrainWordGuessSnapshot>("/api/brain-word-guess", { place: "word" });
  const { attempt, active, busy, move, play, sequence, setError } = solo;

  const sendGuess = useCallback(async (letter: string): Promise<boolean> => {
    const before = sequence.latest();
    const reply = await move({ action: "guess", letter });
    if (!reply) return false;
    if (!reply.ok) {
      const live = !reply.round || reply.round.status === "active";
      if (live && reply.error !== "Already guessed that one.") setError(reply.error ?? "That guess did not go through.");
      return false;
    }
    const next = reply.attempt;
    if (!next) return false;
    if (before && next.length === before.length) {
      const opened = next.revealed.flatMap((char, i) => (char !== "_" && before.revealed[i] === "_" ? [i] : []));
      if (opened.length > 0) {
        if (next.revealed.every((char) => char !== "_")) comboSound(); else clearSound();
        setPopSlots(opened);
      }
    }
    // An empty guess list is a new word, and letters queued for the last one must not be spent on it.
    return next.status === "active" && next.guessed.length > 0;
  }, [move, sequence, setError, setPopSlots]);

  const { pending, push: enqueue } = useActionQueue<string>(sequence, sendGuess);

  const missesHeard = useRef(0);
  useEffect(() => {
    if (!attempt) {
      missesHeard.current = 0;
      return;
    }
    if (attempt.misses === missesHeard.current) return;
    missesHeard.current = attempt.misses;
    play("card");
  }, [attempt, play]);

  const guess = (letter: string) => {
    if (!attempt || !active || busy) return;
    if (attempt.guessed.includes(letter) || pending.includes(letter)) return;
    tapSound();
    enqueue(letter);
  };

  useAnswerKeys((key) => {
    if (!attempt || !active || !/^[a-z]$/i.test(key)) return false;
    guess(key.toLowerCase());
    return true;
  });

  const maxMisses = attempt?.maxMisses ?? wordGuessMissCap(WORD_GUESS_BANDS[stakePressure(wager)].ladder);
  const missesLeft = Math.max(0, maxMisses - (attempt?.misses ?? 0));
  const projectedPayout = attempt && active ? Math.round(attempt.wager * wagerMultiplierForMisses(attempt.misses, attempt.ladder)) : attempt?.payout ?? 0;

  return (
    <SoloShell
      solo={solo}
      leaveMessage="Your wager is still in play on this word. Leaving won't give it up — come back to finish, or use Give Up to settle it now."
      helpTitle="Word Guess"
      help={
        <>
          <p>
            Classic hangman: guess letters to reveal an everyday word. {maxMisses} wrong
            guesses and it&apos;s over — nothing here needs any specialist background.
          </p>
          <p>
            Wager Gold or play free, any time. Solve it in fewer wrong guesses and the wager pays
            more; run out of guesses, or give up early, and it&apos;s gone.
          </p>
        </>
      }
    >
      {!attempt ? (
        <SoloLobby
          solo={solo}
          title="Word Guess, against yourself"
          blurb={
            <>
              Wager on your own vocabulary. Solve the word within {maxMisses} wrong
              guesses and cash out — fewer misses pays more.
            </>
          }
          wager={wager}
          onWager={setWager}
          rules={PRESSURE_RULES}
          free={FREE_PRACTICE}
          staked={`Solve it inside ${maxMisses} wrong guesses. Fewer misses pays more, and running out loses the wager outright.`}
          onStart={() => solo.start({ wager })}
        />
      ) : (
        <div className="duel-match ante-match">
          <div className="duel-scoreline ante-scoreline">
            <span className="ante-clock" aria-live="polite">
              {attempt.wordCount > 1 && `Word ${attempt.wordNumber} of ${attempt.wordCount} · `}
              {active ? `${missesLeft} miss${missesLeft === 1 ? "" : "es"} left` : `${attempt.misses} misses`}
            </span>
            <SoloPot wager={attempt.wager} payout={projectedPayout} />
          </div>

          <div className="wg-word" aria-live="polite">
            {attempt.revealed.map((char, i) => (
              <span
                key={i}
                className={clsx("wg-slot", char !== "_" && "wg-slot-filled", popSlots.includes(i) && "wg-slot-pop")}
              >
                {char === "_" ? "" : char}
              </span>
            ))}
          </div>

          {!solo.settled && (
            <div className="wg-keyboard">
              {ALPHABET.map((letter) => {
                const tried = attempt.guessed.includes(letter);
                const hit = tried && attempt.revealed.includes(letter);
                return (
                  <button
                    key={letter}
                    type="button"
                    className={clsx(
                      "wg-key",
                      hit && "wg-key-hit",
                      tried && !hit && "wg-key-miss",
                      pending.includes(letter) && "wg-key-pending",
                    )}
                    disabled={!active || tried}
                    onClick={() => guess(letter)}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          )}

          {solo.settled ? (
            <SoloResult
              round={attempt}
              won="You got it"
              lost={attempt.misses >= attempt.maxMisses ? "Out of guesses" : "You gave up"}
              detail={attempt.status === "won" && attempt.wordCount > 1 ? `All ${attempt.wordCount} words solved` : `The word was ${attempt.word}`}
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
