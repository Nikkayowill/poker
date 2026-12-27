"use client";

import { useCallback, useMemo, useState } from "react";
import clsx from "clsx";
import { Eraser } from "lucide-react";
import { GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell, TierPicker } from "@/components/arcade/solo-ui";
import { useFlash, useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { MIN_ANTE_UP_WAGER, anteUpTierAllowed, tierForStake } from "@/lib/arcade/ante-up-stakes";
import { STAKE_PRESSURE_STEPS } from "@/lib/arcade/stake-pressure";
import { clearedSlotGuesses, placedSlotGuesses } from "@/lib/arcade/puzzles/word-fill-in-grid";
import { clearSound, comboSound, tapSound } from "@/lib/audio/ui-sounds";
import {
  ANTE_UP_WORD_FILL_IN_TIERS,
  anteUpWordFillInTerms,
  type AnteUpWordFillInSnapshot,
  type AnteUpWordFillInTier,
} from "@/lib/arcade/ante-up-word-fill-in";
import { formatDuration } from "@/lib/arcade/puzzles/sudoku";

const REGULAR_GRID_SIDE = 9;

const TIERS: readonly { id: AnteUpWordFillInTier; label: string }[] = [
  { id: "quick", label: "Quick" },
  { id: "marathon", label: "Marathon" },
];

function marathonLine(wager: number): string {
  const clock = formatDuration(anteUpWordFillInTerms("marathon", wager).timeLimitMs);
  return `Marathon only: the big 11x11 grid, sixteen words that all cross, on a ${clock} clock.`;
}

const STAKE_RULES = {
  1: [marathonLine(STAKE_PRESSURE_STEPS[0])],
  2: [marathonLine(STAKE_PRESSURE_STEPS[1])],
  3: [marathonLine(STAKE_PRESSURE_STEPS[2])],
};

function tierLabel(id: AnteUpWordFillInTier): string {
  return TIERS.find((tier) => tier.id === id)?.label ?? id;
}

function isAcross(cells: readonly number[]): boolean {
  return cells.length > 1 && cells[1] - cells[0] === 1;
}

type PendingMove =
  | { action: "place"; slot: number; word: string }
  | { action: "clear"; slot: number };

function spelled(guesses: string, cells: readonly number[]): string {
  return cells.map((cell) => guesses[cell]).join("");
}

const NO_CELEBRATION = { cells: [] as readonly number[], combo: false };

export function AnteUpWordFillIn() {
  const [tier, setTier] = useState<AnteUpWordFillInTier>("quick");
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const [selected, setSelected] = useState<number | null>(null);
  const [armedWord, setArmedWord] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useFlash(NO_CELEBRATION, 460);
  const solo = useSoloAttempt<AnteUpWordFillInSnapshot>("/api/ante-up-word-fill-in", { clock: "always" });
  const { attempt, active, move: sendAction, play, sequence } = solo;

  const sendMove = useCallback(async (move: PendingMove): Promise<boolean> => {
    const reply = await sendAction(move);
    return reply !== null && (reply.ok || reply.round?.status === "active");
  }, [sendAction]);

  const moves = useActionQueue<PendingMove>(sequence, sendMove);

  const board = attempt?.board ?? null;
  const slots = useMemo(() => board?.slots ?? [], [board]);

  const guesses = useMemo(() => {
    let next = board?.guesses ?? "";
    for (const move of moves.pending) {
      next = move.action === "place"
        ? placedSlotGuesses(next, slots, move.slot, move.word)
        : clearedSlotGuesses(next, slots, move.slot);
    }
    return next;
  }, [board, slots, moves.pending]);

  const bars = useMemo(() => {
    const right = new Set<number>();
    const below = new Set<number>();
    if (!board) return { right, below };
    const size = attempt?.gridSize ?? 0;
    const joined = new Set<string>();
    for (const cells of slots) {
      for (let i = 1; i < cells.length; i += 1) joined.add(`${cells[i - 1]}-${cells[i]}`);
    }
    const open = (index: number) => board.pattern[index] !== "#";
    for (let index = 0; index < board.pattern.length; index += 1) {
      if (!open(index)) continue;
      if ((index + 1) % size !== 0 && open(index + 1) && !joined.has(`${index}-${index + 1}`)) {
        right.add(index);
      }
      if (index + size < board.pattern.length && open(index + size) && !joined.has(`${index}-${index + size}`)) {
        below.add(index);
      }
    }
    return { right, below };
  }, [board, slots, attempt?.gridSize]);

  const placedWords = useMemo(() => {
    const placed = new Set<string>();
    if (!board) return placed;
    const listed = new Set(board.words);
    for (const cells of slots) {
      const word = spelled(guesses, cells);
      if (listed.has(word)) placed.add(word);
    }
    return placed;
  }, [board, slots, guesses]);

  const clashCells = useMemo(() => {
    const clash = new Set<number>();
    if (!board || board.status !== "active") return clash;
    const listed = new Set(board.words);
    for (const cells of slots) {
      const word = spelled(guesses, cells);
      if (/^[A-Z]+$/.test(word) && !listed.has(word)) cells.forEach((cell) => clash.add(cell));
    }
    return clash;
  }, [board, slots, guesses]);

  const wordsByLength = useMemo(() => {
    const groups = new Map<number, string[]>();
    for (const word of board?.words ?? []) {
      const group = groups.get(word.length) ?? [];
      group.push(word);
      groups.set(word.length, group);
    }
    return [...groups.entries()].sort((a, b) => a[0] - b[0]);
  }, [board]);

  const selectedCells = active && selected !== null ? slots[selected] ?? null : null;
  const selectedSet = useMemo(() => new Set(selectedCells ?? []), [selectedCells]);

  const start = () => {
    if (!solo.start({ tier, wager })) return;
    setSelected(null);
    setArmedWord(null);
    moves.clear();
  };

  const place = (slot: number, word: string) => {
    if (!board || !active || solo.isSending()) return;
    const cells = slots[slot];
    if (!cells || cells.length !== word.length) return;
    setArmedWord(null);
    if (spelled(guesses, cells) === word) return;

    const nextGuesses = placedSlotGuesses(guesses, slots, slot, word);
    const listed = new Set(board.words);
    const placedSlotsOf = (letters: string) => {
      const placed = new Set<number>();
      slots.forEach((slotCells, index) => {
        if (listed.has(spelled(letters, slotCells))) placed.add(index);
      });
      return placed;
    };
    const before = placedSlotsOf(guesses);
    const after = placedSlotsOf(nextGuesses);
    const newlyPlaced = [...after].filter((index) => !before.has(index));

    play("ui");
    setSelected(null);
    moves.push({ action: "place", slot, word });

    if (newlyPlaced.length > 0) {
      const cellSet = new Set<number>();
      for (const index of newlyPlaced) for (const cell of slots[index]) cellSet.add(cell);
      const isCombo = newlyPlaced.length > 1;
      if (isCombo) comboSound(); else clearSound();
      setCelebrate({ cells: [...cellSet].sort((a, b) => a - b), combo: isCombo });
    }
  };

  const clearSlot = () => {
    if (!board || !active || selected === null || solo.isSending()) return;
    const slot = selected;
    if (clearedSlotGuesses(guesses, slots, slot) === guesses) return;
    tapSound();
    setSelected(null);
    moves.push({ action: "clear", slot });
  };

  const tapCell = (index: number) => {
    if (!board || !active) return;
    let through = slots
      .map((cells, slot) => ({ cells, slot }))
      .filter(({ cells }) => cells.includes(index));
    if (armedWord) {
      const fitting = through.filter(({ cells }) => cells.length === armedWord.length);
      if (fitting.length > 0) through = fitting;
    }
    if (through.length === 0) return;
    through.sort((a, b) => Number(isAcross(b.cells)) - Number(isAcross(a.cells)));
    const current = through.findIndex(({ slot }) => slot === selected);
    const next = through[(current + 1) % through.length].slot;

    if (armedWord && slots[next].length === armedWord.length) {
      place(next, armedWord);
      return;
    }
    tapSound();
    setArmedWord(null);
    setSelected(next);
  };

  const tapWord = (word: string) => {
    if (!active) return;
    if (selected !== null && slots[selected]?.length === word.length) {
      place(selected, word);
      return;
    }
    tapSound();
    setSelected(null);
    setArmedWord((current) => (current === word ? null : word));
  };

  const resign = () => {
    if (moves.queued().length === 0) solo.resign();
  };

  const terms = anteUpWordFillInTerms(tier, wager);
  const revealAnswer = solo.settled && attempt?.status !== "won" && board?.solution;

  const selectionHint = (() => {
    if (!board || !selectedCells) {
      return armedWord
        ? `${armedWord}: tap a ${armedWord.length}-letter slot to put it there.`
        : "Tap a slot in the grid, then tap a word to drop it in.";
    }
    const pattern = spelled(guesses, selectedCells).replace(/_/g, "·");
    const broken = /^[A-Z]+$/.test(pattern) && !board.words.includes(pattern);
    return `${isAcross(selectedCells) ? "Across" : "Down"}, ${selectedCells.length} letters: ${pattern}${broken ? ", not a list word" : ""}`;
  })();

  return (
    <SoloShell
      solo={solo}
      leaveMessage="Your wager is still in play on this grid. Leaving won't give it up. Come back to finish, or use Give up to settle it now."
      noGold="…"
      helpTitle="Word Fill-In"
      help={
        <>
          <p>
            It is a crossword with no clues. You get the list of every word in the grid, and each
            word goes in exactly once. Word length and the letters where words cross are all you
            have to go on.
          </p>
          <p>
            Tap a slot in the grid, then tap a word from the list to drop it in. Tap a crossing
            square again to switch between across and down. Use Clear to empty a slot. A word
            dropped in writes over the squares it crosses, and red letters mark a slot that no
            longer spells a word from the list.
          </p>
          <p>
            Wager Gold or play free. The clock starts when you place your first word. Fill the
            whole grid before it runs out and you win. Run out of time, or give up, and the wager
            is gone.
          </p>
        </>
      }
    >
      {!attempt || !board ? (
        <SoloLobby
          solo={solo}
          title="Word Fill-In, against the clock"
          blurb={
            <>
              Every word on the list fits the grid exactly once, and there are no clues. Wager on
              your own reading of it and cash out up to {ANTE_UP_WORD_FILL_IN_TIERS.marathon.multiplier}x.
            </>
          }
          tiers={
            <TierPicker
              game="word-fill-in"
              label="Grid"
              lockClass="wf-tier-locked"
              tiers={TIERS.map(({ id, label }) => {
                const { grid, timeLimitMs, multiplier } = anteUpWordFillInTerms(id, wager);
                return {
                  id,
                  label,
                  lines: [grid === "large" ? "Big 11×11 grid" : "9×9 grid", `${formatDuration(timeLimitMs)} · ${multiplier}x`],
                };
              })}
              value={tier}
              wager={wager}
              onPick={setTier}
            />
          }
          wager={wager}
          onWager={(next) => {
            setWager(next);
            setTier((current) => tierForStake("word-fill-in", current, next));
          }}
          rules={STAKE_RULES}
          free="Free practice. No payout on a solve, but nothing at risk either."
          staked={`Fill the grid inside ${formatDuration(terms.timeLimitMs)} and cash out ${Math.round(wager * terms.multiplier).toLocaleString()} Gold (${terms.multiplier}x). Run out of time and the wager is gone.`}
          blocked={anteUpTierAllowed("word-fill-in", tier, wager) ? null : "Pick a bigger grid"}
          onStart={start}
        />
      ) : (
        <div className="duel-match ante-match wf-match">
          <div className="duel-scoreline ante-scoreline wf-scoreline">
            <span className="wf-count" aria-label={`${placedWords.size} of ${board.words.length} words placed`}>
              <strong>{placedWords.size}</strong>/{board.words.length}
            </span>
            <span className="ante-clock" aria-live="polite">
              {formatDuration(solo.clockMs)}
            </span>
            <SoloPot
              wager={attempt.wager}
              payout={active ? Math.round(attempt.wager * attempt.multiplier) : attempt.payout}
            />
          </div>

          <div className="wf-play" aria-busy={solo.busy || moves.pending.length > 0}>
            <div
              className={clsx(
                "wf-grid",
                attempt.gridSize > REGULAR_GRID_SIDE && "wf-grid-large",
                celebrate.combo && "wf-grid-combo",
              )}
              role="group"
              aria-label="Word grid"
              style={{ "--wf-size": attempt.gridSize } as React.CSSProperties}
            >
              {[...board.pattern].map((cell, index) => {
                const row = Math.floor(index / attempt.gridSize) + 1;
                const column = (index % attempt.gridSize) + 1;
                if (cell === "#") {
                  return <span key={index} className="wf-cell wf-cell-black" aria-hidden="true" />;
                }
                const guess = guesses[index];
                const letter = /[A-Z]/.test(guess) ? guess : "";
                const unconfirmed = guess !== board.guesses[index];
                const answer = revealAnswer ? board.solution?.[index] ?? "" : "";
                const wrong = Boolean(answer) && letter !== answer;
                const celebrateOrder = celebrate.cells.indexOf(index);
                return (
                  <button
                    key={index}
                    type="button"
                    className={clsx(
                      "wf-cell",
                      selectedSet.has(index) && "wf-cell-selected",
                      bars.right.has(index) && "wf-bar-right",
                      bars.below.has(index) && "wf-bar-below",
                      wrong && "wf-cell-revealed",
                      clashCells.has(index) && "wf-cell-clash",
                      unconfirmed && "wf-cell-pending",
                      celebrateOrder !== -1 && "wf-cell-complete",
                    )}
                    style={celebrateOrder !== -1 ? ({ "--wf-complete-i": celebrateOrder } as React.CSSProperties) : undefined}
                    disabled={!active}
                    aria-label={`Row ${row}, column ${column}, ${letter || "empty"}`}
                    onClick={() => tapCell(index)}
                  >
                    {wrong ? answer : letter}
                  </button>
                );
              })}
            </div>

            <div className="wf-side">
              {solo.settled ? (
                <SoloResult
                  round={attempt}
                  className="wf-result"
                  won="Grid filled"
                  lost="Gave up"
                  detail={
                    <>
                      {formatDuration(solo.clockMs)} · {tierLabel(attempt.tier)} · {placedWords.size} of{" "}
                      {board.words.length} words
                    </>
                  }
                  onPlayAgain={() => { solo.setAttempt(null); setSelected(null); setArmedWord(null); }}
                >
                  {revealAnswer && <span>Red letters show the answers you missed.</span>}
                </SoloResult>
              ) : (
                <div className="wf-toolbar">
                  <p className="ms-hint wf-hint" aria-live="polite">{selectionHint}</p>
                  <button
                    type="button"
                    className="wf-clear"
                    disabled={!selectedCells || selectedCells.every((cell) => !/[A-Z]/.test(guesses[cell]))}
                    onClick={clearSlot}
                  >
                    <Eraser size={14} aria-hidden="true" /> Clear
                  </button>
                </div>
              )}

              <div className={clsx("wf-words", !active && "wf-words-settled")} aria-label="Word list">
                {wordsByLength.map(([length, words]) => (
                  <section key={length} className="wf-group" aria-label={`${length} letters`}>
                    <h2 aria-hidden="true">{length}</h2>
                    {words.map((word) => {
                      const placed = placedWords.has(word);
                      const fits = selectedCells === null || selectedCells.length === word.length;
                      const armed = active && armedWord === word;
                      return (
                        <button
                          key={word}
                          type="button"
                          className={clsx("wf-word", placed && "wf-word-placed", armed && "wf-word-armed")}
                          disabled={!active || !fits}
                          aria-pressed={armed}
                          aria-label={placed ? `${word}, placed` : word}
                          onClick={() => tapWord(word)}
                        >
                          {word}
                        </button>
                      );
                    })}
                  </section>
                ))}
              </div>

              {active && (
                <GiveUp className="wf-controls" disabled={solo.busy || moves.pending.length > 0} onClick={resign} />
              )}
            </div>
          </div>
        </div>
      )}
    </SoloShell>
  );
}
