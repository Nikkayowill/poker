"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { CornerDownLeft, Delete } from "lucide-react";
import { DailyPuzzle, dailyShareLink, useDailyPuzzle } from "@/components/arcade/daily-puzzle";
import { WORD_STACK_PRESSURE_RULES, WORD_STACK_TIER_LABELS } from "@/lib/arcade/ante-up-word-stack";
import { wordStackShareText } from "@/lib/arcade/puzzles/share";
import {
  WORD_STACK_MAX_GUESSES,
  WORD_STACK_WORD_LENGTH,
  type WordStackSnapshot,
  type WordStackTile,
} from "@/lib/arcade/puzzles/word-stack";
import { clearSound, selectSound, tapSound } from "@/lib/audio/ui-sounds";

const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

export function WordStackBoard({ day, onExit }: { day?: string; onExit?: () => void } = {}) {
  const daily = useDailyPuzzle<WordStackSnapshot & { wager: number; payout: number }>("word-stack", day);
  const { round, finished, playable } = daily;
  const [draft, setDraft] = useState("");

  const submit = () => {
    if (!playable) return;
    if (draft.length !== WORD_STACK_WORD_LENGTH) {
      daily.flash(`A guess is ${WORD_STACK_WORD_LENGTH} letters.`);
      return;
    }
    void daily.act({ guess: draft }).then(({ ok, rolledOver }) => {
      if (ok) clearSound();
      if (ok || rolledOver) setDraft("");
    });
  };

  const type = (letter: string) => {
    if (playable) setDraft((current) => (current.length >= WORD_STACK_WORD_LENGTH ? current : current + letter));
  };

  const backspace = () => {
    if (playable) setDraft((current) => current.slice(0, -1));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Enter") submit();
      else if (event.key === "Backspace") backspace();
      else if (/^[a-zA-Z]$/.test(event.key)) type(event.key.toLowerCase());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const rows = useMemo(() => {
    const played = (round?.guesses ?? []).map((guess, index) => ({
      letters: guess.split(""),
      tiles: round?.results[index] ?? [],
      state: "played" as const,
    }));
    const drafting =
      round && !finished
        ? [{
          letters: draft.padEnd(WORD_STACK_WORD_LENGTH, " ").split("").map((c) => c.trim()),
          tiles: [] as WordStackTile[],
          state: "drafting" as const,
        }]
        : [];
    const blanks = Array.from(
      { length: Math.max(0, WORD_STACK_MAX_GUESSES - played.length - drafting.length) },
      () => ({ letters: Array(WORD_STACK_WORD_LENGTH).fill(""), tiles: [] as WordStackTile[], state: "empty" as const }),
    );
    return [...played, ...drafting, ...blanks];
  }, [draft, finished, round]);

  return (
    <DailyPuzzle
      daily={daily}
      onExit={onExit}
      title={
        <>
          Daily Word Stack
          {round?.wordTier && <span className="word-stack-hard-badge">{WORD_STACK_TIER_LABELS[round.wordTier]}</span>}
        </>
      }
      tagline={
        round?.wordTier
          ? "Six guesses · A harder word for big stakes"
          : round?.wager
            ? "Six guesses · A word dealt only to you"
            : "Six guesses · One word a day for everyone"
      }
      progress={`${round?.guesses.length}/${round?.maxGuesses} guesses`}
      leaveMessage="Your wager is still in play on today's word. Leaving won't give it up — come back and finish your guesses."
      helpTitle="Word Stack"
      help={
        <>
          <p>
            Guess the secret five-letter word in six tries. Each guess scores letter by letter:
            green means the right letter in the right spot, gold means it&apos;s in the word but
            in the wrong spot. Solve it before your guesses run out and you win.
          </p>
          <p>
            You get one board a day: play today&apos;s shared word free, or wager on a word dealt
            only to you. Choose before it opens. Fewer guesses
            pays more; scraping the answer on your last guess pays back less than you staked, and
            missing all six loses the wager outright. Whatever you wager, the payout it can earn
            is locked in the moment the round opens.
          </p>
          <p>
            From 10,000 Gold the word is a harder one, and the bigger the stake, the harder it gets.
            You can still guess any word you like.
          </p>
        </>
      }
      noun="word"
      staked="Fewer guesses, bigger payout. Scraping it on the last guess pays back less than you staked, and missing all six loses the wager outright."
      rules={WORD_STACK_PRESSURE_RULES}
      verdict={
        round?.status === "won" ? (
          `Solved in ${round.guesses.length}.`
        ) : (
          <>
            Out of guesses.
            {round?.answer && <em> The word was <strong>{round.answer.toUpperCase()}</strong>.</em>}
          </>
        )
      }
      shareText={round && wordStackShareText(round, dailyShareLink("word-stack"))}
    >
      {round && (
        <section className="word-stack-grid" aria-label="Guesses" aria-busy={daily.busy}>
          {rows.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className={clsx(
                "word-stack-row",
                row.state === "drafting" && daily.notice && "word-stack-row-shake",
              )}
            >
              {Array.from({ length: WORD_STACK_WORD_LENGTH }, (_, column) => (
                <span
                  key={column}
                  className={clsx(
                    "word-stack-tile",
                    row.tiles[column] && `word-stack-tile-${row.tiles[column]}`,
                    row.letters[column] && row.state === "drafting" && "word-stack-tile-filled",
                  )}
                  style={row.state === "played" ? { animationDelay: `${column * 90}ms` } : undefined}
                >
                  {row.letters[column] ?? ""}
                </span>
              ))}
            </div>
          ))}
        </section>
      )}

      {round && !finished && (
        <section className="word-stack-keyboard" aria-label="Keyboard">
          {KEY_ROWS.map((row, index) => (
            <div key={row} className="word-stack-keyrow">
              {index === 2 && (
                <button
                  type="button"
                  className="word-stack-key word-stack-key-wide"
                  onClick={() => { selectSound(); submit(); }}
                  disabled={!playable}
                  aria-label="Submit guess"
                >
                  <CornerDownLeft size={15} aria-hidden="true" />
                </button>
              )}
              {row.split("").map((letter) => (
                <button
                  key={letter}
                  type="button"
                  className={clsx(
                    "word-stack-key",
                    round?.keyboard[letter] && `word-stack-key-${round.keyboard[letter]}`,
                  )}
                  onClick={() => { tapSound(); type(letter); }}
                  disabled={!playable}
                >
                  {letter}
                </button>
              ))}
              {index === 2 && (
                <button
                  type="button"
                  className="word-stack-key word-stack-key-wide"
                  onClick={() => { tapSound(); backspace(); }}
                  disabled={!playable}
                  aria-label="Delete letter"
                >
                  <Delete size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </section>
      )}
    </DailyPuzzle>
  );
}
