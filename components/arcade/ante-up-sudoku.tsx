"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Eraser, Pencil, X } from "lucide-react";
import { FREE_PRACTICE, GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell, TierPicker, capitalized, clockLabel } from "@/components/arcade/solo-ui";
import { useFlash, useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { clearSound, comboSound, selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { ANTE_UP_TIERS, MIN_ANTE_UP_WAGER, anteUpTimeLimitMs, type AnteUpSnapshot } from "@/lib/arcade/ante-up";
import { anteUpStakeProblem, tierForStake } from "@/lib/arcade/ante-up-stakes";
import {
  SUDOKU_CELLS,
  SUDOKU_DIFFICULTIES,
  SUDOKU_SIZE,
  boxOf,
  columnOf,
  formatDuration,
  rowOf,
  type SudokuDifficulty,
} from "@/lib/arcade/puzzles/sudoku";

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const STAKE_RULES = {
  1: [`Medium grid or harder. Medium runs ${clockLabel(ANTE_UP_TIERS.medium.rankedTimeLimitMs)}.`],
  2: [`Hard grid or harder, on a ${clockLabel(ANTE_UP_TIERS.hard.rankedTimeLimitMs)} clock. Every one needs hidden singles.`],
  3: [
    "Expert grid only. Singles alone won't finish it.",
    "Expect to need pairs, pointing and wings.",
  ],
} as const;

interface PendingFill {
  index: number;
  value: number;
}

/** Every cell of a row, column or box that filling `index` just completed. */
function newlyCompletedCells(board: readonly number[], index: number): number[] {
  const all = board.map((_, cell) => cell);
  const units = [rowOf, columnOf, boxOf].map((unitOf) => all.filter((cell) => unitOf(cell) === unitOf(index)));
  const done = new Set(units.filter((cells) => cells.every((cell) => board[cell] !== 0)).flat());
  return [...done].sort((a, b) => a - b);
}

const NO_CELEBRATION = { cells: [] as readonly number[], combo: false };

export function AnteUpSudoku() {
  const [difficulty, setDifficulty] = useState<SudokuDifficulty>("easy");
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const [selected, setSelected] = useState<number | null>(null);
  const [rejected, setRejected] = useFlash<number | null>(null, 420);
  const [notesMode, setNotesMode] = useState(false);
  // Pencil marks stay in the browser: the server only ever stores a committed digit.
  const [notes, setNotes] = useState<Record<number, Set<number>>>({});
  const [celebrate, setCelebrate] = useFlash(NO_CELEBRATION, 500);
  const solo = useSoloAttempt<AnteUpSnapshot>("/api/ante-up", { clock: "always" });
  const { attempt, active, busy, move, play, sequence } = solo;

  const clearPeerNotes = useCallback((cellIndex: number, value: number) => {
    setNotes((prev) => {
      let changed = false;
      const next: Record<number, Set<number>> = {};
      for (const [key, digits] of Object.entries(prev)) {
        const index = Number(key);
        if (index === cellIndex) { changed = true; continue; }
        const isPeer =
          rowOf(index) === rowOf(cellIndex) ||
          columnOf(index) === columnOf(cellIndex) ||
          boxOf(index) === boxOf(cellIndex);
        if (isPeer && digits.has(value)) {
          changed = true;
          const filtered = new Set(digits);
          filtered.delete(value);
          if (filtered.size > 0) next[index] = filtered;
        } else {
          next[index] = digits;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  /** False drops the rest of the queue, which only happens once the attempt is over or unreachable. */
  const sendFill = useCallback(async ({ index, value }: PendingFill): Promise<boolean> => {
    const mistakes = sequence.latest()?.mistakes ?? 0;
    const reply = await move({ action: "fill", index, value });
    if (!reply) return false;
    if (!reply.ok) {
      if (reply.round?.status !== "active") return false;
      // A board that moved on is refused too; only a wrong digit raises the count.
      if (reply.round.mistakes > mistakes) setRejected(index);
      return true;
    }
    if (value === 0) return true;
    play("ui");
    clearPeerNotes(index, value);
    const next = reply.attempt;
    const completed = next ? newlyCompletedCells(next.puzzle.map((given, i) => given || next.entries[i]), index) : [];
    if (completed.length > 0) {
      const combo = completed.length > SUDOKU_SIZE;
      if (combo) comboSound(); else clearSound();
      setCelebrate({ cells: completed, combo });
    }
    return true;
  }, [clearPeerNotes, move, play, sequence, setCelebrate, setRejected]);

  const fills = useActionQueue<PendingFill>(sequence, sendFill);

  const entries = useMemo(() => {
    if (!attempt) return [];
    if (fills.pending.length === 0) return attempt.entries;
    const next = [...attempt.entries];
    for (const fill of fills.pending) next[fill.index] = fill.value;
    return next;
  }, [attempt, fills.pending]);

  const start = () => {
    if (!solo.start({ difficulty, wager })) return;
    setSelected(null);
    setNotes({});
    fills.clear();
  };

  const fill = (value: number) => {
    if (!attempt || selected === null || !active) return;
    if (attempt.puzzle[selected] !== 0 || entries[selected] === value) return;
    fills.push({ index: selected, value });
  };

  const toggleNote = (digit: number) => {
    if (!attempt || selected === null) return;
    if (attempt.puzzle[selected] !== 0 || entries[selected] !== 0) return;
    tapSound();
    const cellIndex = selected;
    setNotes((prev) => {
      const current = new Set(prev[cellIndex] ?? []);
      if (current.has(digit)) current.delete(digit); else current.add(digit);
      const next = { ...prev };
      if (current.size > 0) next[cellIndex] = current; else delete next[cellIndex];
      return next;
    });
  };

  const clearNotes = () => {
    if (selected === null || !notes[selected]) return;
    tapSound();
    const cellIndex = selected;
    setNotes((prev) => {
      const next = { ...prev };
      delete next[cellIndex];
      return next;
    });
  };

  const onKey = (event: KeyboardEvent): boolean => {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const move = moves[event.key];
    if (move) {
      const clamp = (n: number) => Math.min(SUDOKU_SIZE - 1, Math.max(0, n));
      setSelected((current) => {
        if (current === null) return 0;
        return clamp(rowOf(current) + move[0]) * SUDOKU_SIZE + clamp(columnOf(current) + move[1]);
      });
      return true;
    }
    if (event.repeat || busy) return false;
    if (event.key.toLowerCase() === "n") {
      selectSound();
      setNotesMode((mode) => !mode);
      return true;
    }
    if (selected === null) return false;
    if (/^[1-9]$/.test(event.key)) {
      const digit = Number(event.key);
      if (notesMode) toggleNote(digit); else fill(digit);
      return true;
    }
    if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
      if (notesMode) clearNotes(); else fill(0);
      return true;
    }
    return false;
  };

  const keyHandler = useRef(onKey);
  useEffect(() => {
    keyHandler.current = onKey;
  });
  useEffect(() => {
    if (!active) return;
    const listen = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector("[role='dialog']")) return;
      if (keyHandler.current(event)) event.preventDefault();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [active]);

  const tier = ANTE_UP_TIERS[difficulty];
  const stakeProblem = anteUpStakeProblem("sudoku", difficulty, wager);

  return (
    <SoloShell
      solo={solo}
      helpTitle="Sudoku"
      help={
        <>
          <p>
            Fill the 9×9 grid so every row, column, and 3×3 box holds 1 through 9 exactly once.
            Every grid is generated fresh with a guaranteed unique solution, so you can play as
            often as you like — there&apos;s no shared daily board here.
          </p>
          <p>
            Pick a difficulty, then wager Gold or play free. Beat the grid before its clock runs
            out and you win; let the clock expire or give up and the wager is gone. A wrong digit
            costs a mistake, and the third mistake ends the grid. Harder difficulties run a longer clock
            and pay more on a win. Bigger stakes need harder grids: 10k and up plays Medium or
            harder, 100k Hard or harder, and 1M Expert only, and from 10k some clocks are
            tighter. Your wager, clock and payout are locked in the moment you ante up.
          </p>
        </>
      }
    >
      {!attempt ? (
        <SoloLobby
          solo={solo}
          title="Sudoku, against the clock"
          blurb={
            <>
              Wager on your own ability. Beat the grid before time runs out and cash out up to{" "}
              {ANTE_UP_TIERS.expert.multiplier}x. The harder the grid, the more it pays. Big stakes play the hard ones.
            </>
          }
          tiers={
            <TierPicker
              game="sudoku"
              className="sk-difficulties"
              tiers={SUDOKU_DIFFICULTIES.map((id) => ({
                id,
                label: capitalized(id),
                lines: [`${clockLabel(anteUpTimeLimitMs(id, wager))} · ${ANTE_UP_TIERS[id].multiplier}x`],
              }))}
              value={difficulty}
              wager={wager}
              onPick={setDifficulty}
            />
          }
          wager={wager}
          onWager={(next) => {
            setWager(next);
            setDifficulty((current) => tierForStake("sudoku", current, next));
          }}
          rules={STAKE_RULES}
          free={FREE_PRACTICE}
          staked={
            stakeProblem ??
            `Beat ${difficulty} inside ${clockLabel(anteUpTimeLimitMs(difficulty, wager))} and cash out ${Math.round(wager * tier.multiplier).toLocaleString()} Gold (${tier.multiplier}x). Miss it and the wager is gone.`
          }
          blocked={stakeProblem && "Pick a harder grid"}
          onStart={start}
        />
      ) : (
        <div className="duel-match ante-match">
          <div className="duel-scoreline ante-scoreline">
            <span className="ante-clock" aria-live="polite">
              {formatDuration(active ? solo.clockMs : attempt.elapsedMs)}
            </span>
            {active && (
              <span
                className={clsx("ng-mistakes", attempt.mistakes > 0 && "ng-mistakes-spent")}
                aria-label={`${attempt.maxMistakes - attempt.mistakes} mistakes left`}
              >
                <X size={13} aria-hidden="true" />
                <strong>{attempt.maxMistakes - attempt.mistakes}</strong>
              </span>
            )}
            <SoloPot wager={attempt.wager} payout={attempt.payout} />
          </div>

          <div className={clsx("sk-grid", celebrate.combo && "sk-grid-combo")} role="grid" aria-label="Sudoku grid">
            {Array.from({ length: SUDOKU_CELLS }, (_, index) => {
              const given = attempt.puzzle[index];
              const entry = entries[index];
              const value = given || entry;
              const isSelected = selected === index;
              const peer =
                selected !== null &&
                (rowOf(selected) === rowOf(index) ||
                  columnOf(selected) === columnOf(index) ||
                  boxOf(selected) === boxOf(index));
              const twin = selected !== null && value !== 0
                && value === (attempt.puzzle[selected] || entries[selected]);
              const cellNotes = value === 0 ? notes[index] : undefined;
              const celebrateOrder = celebrate.cells.indexOf(index);

              return (
                <button
                  key={index}
                  type="button"
                  role="gridcell"
                  className={clsx(
                    "sk-cell",
                    given !== 0 && "sk-cell-given",
                    isSelected && "sk-cell-selected",
                    !isSelected && peer && "sk-cell-peer",
                    !isSelected && twin && "sk-cell-twin",
                    rejected === index && "sk-cell-wrong",
                    celebrateOrder !== -1 && "sk-cell-complete",
                    columnOf(index) % 3 === 0 && "sk-cell-box-left",
                    rowOf(index) % 3 === 0 && "sk-cell-box-top",
                    columnOf(index) === SUDOKU_SIZE - 1 && "sk-cell-box-right",
                    rowOf(index) === SUDOKU_SIZE - 1 && "sk-cell-box-bottom",
                  )}
                  style={celebrateOrder !== -1 ? ({ "--sk-complete-i": celebrateOrder } as React.CSSProperties) : undefined}
                  disabled={!active}
                  aria-label={
                    `Row ${rowOf(index) + 1}, column ${columnOf(index) + 1}` +
                    (value ? `, ${value}` : cellNotes?.size ? `, candidates ${[...cellNotes].sort().join(", ")}` : ", empty")
                  }
                  onClick={() => { tapSound(); setSelected(index); }}
                >
                  {value ? (
                    value
                  ) : cellNotes?.size ? (
                    <span className="sk-notes" aria-hidden="true">
                      {DIGITS.map((digit) => (
                        <span key={digit} className="sk-note">{cellNotes.has(digit) ? digit : ""}</span>
                      ))}
                    </span>
                  ) : (
                    ""
                  )}
                </button>
              );
            })}
          </div>

          {solo.settled ? (
            <SoloResult
              round={attempt}
              won="You beat it"
              lost={attempt.mistakes >= attempt.maxMistakes ? "Too many mistakes" : "Gave up"}
              detail={
                <>
                  {formatDuration(attempt.elapsedMs)} · {attempt.mistakes} {attempt.mistakes === 1 ? "mistake" : "mistakes"}
                </>
              }
              onPlayAgain={() => { solo.setAttempt(null); setSelected(null); setNotes({}); }}
            />
          ) : (
            <>
              <div className="sk-toolbar">
                <button
                  type="button"
                  className={clsx("sk-notes-toggle", notesMode && "sk-notes-toggle-active")}
                  aria-pressed={notesMode}
                  disabled={busy}
                  onClick={() => { selectSound(); setNotesMode((mode) => !mode); }}
                >
                  <Pencil size={13} aria-hidden="true" />
                  Notes {notesMode ? "on" : "off"}
                </button>
              </div>
              <div className="sk-pad" role="group" aria-label="Digits">
                {DIGITS.map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    className="sk-key"
                    disabled={busy || selected === null}
                    onClick={() => (notesMode ? toggleNote(digit) : fill(digit))}
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  className="sk-key sk-key-erase"
                  disabled={busy || selected === null}
                  aria-label={notesMode ? "Clear notes" : "Erase"}
                  onClick={() => (notesMode ? clearNotes() : fill(0))}
                >
                  <Eraser size={15} aria-hidden="true" />
                </button>
              </div>
              <GiveUp disabled={busy} onClick={() => { if (solo.resign()) fills.clear(); }} />
            </>
          )}
        </div>
      )}
    </SoloShell>
  );
}
