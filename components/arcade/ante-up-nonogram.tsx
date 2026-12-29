"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import clsx from "clsx";
import { Lightbulb, Move, Pencil, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell, TierPicker, capitalized, clockLabel, useWager } from "@/components/arcade/solo-ui";
import { useFlash, useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { anteUpStakeProblem, tierForStake } from "@/lib/arcade/ante-up-stakes";
import { clearSound, comboSound, selectSound, tapSound } from "@/lib/audio/ui-sounds";
import {
  ANTE_UP_NONOGRAM_TIERS,
  anteUpNonogramAutoCrossAllowed,
  anteUpNonogramTimeLimitMs,
  type AnteUpNonogramSnapshot,
} from "@/lib/arcade/ante-up-nonogram";
import {
  MARK_CROSSED,
  MARK_FILLED,
  MARK_UNKNOWN,
  NONOGRAM_DIFFICULTIES,
  SOLUTION_FILLED,
  nonogramClueProgress,
  type NonogramDifficulty,
  type NonogramMark,
} from "@/lib/arcade/puzzles/nonogram";
import { formatDuration } from "@/lib/arcade/puzzles/sudoku";

const CELL_PX: Readonly<Record<number, number>> = { 5: 46, 10: 34, 15: 28, 20: 26, 25: 24 };

const ZOOM_STEPS = [0.5, 0.65, 0.8, 1, 1.25, 1.5] as const;
const DEFAULT_ZOOM_INDEX = ZOOM_STEPS.indexOf(1);

type NonogramTool = "fill" | "cross" | "pan";

type PendingAction = { kind: "stroke"; indexes: number[]; mark: NonogramMark } | { kind: "undo" } | { kind: "hint" };

function bestKey(difficulty: NonogramDifficulty): string {
  return `stackchips:nonogram:best:${difficulty}`;
}

function readBest(difficulty: NonogramDifficulty): number | null {
  try {
    const raw = window.localStorage.getItem(bestKey(difficulty));
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeBest(difficulty: NonogramDifficulty, ms: number): void {
  try {
    window.localStorage.setItem(bestKey(difficulty), String(Math.round(ms)));
  } catch {
  }
  for (const listener of bestListeners) listener();
}

const bestListeners = new Set<() => void>();

function subscribeBests(listener: () => void): () => void {
  bestListeners.add(listener);
  return () => { bestListeners.delete(listener); };
}

function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
  }
}

function rankedClock(id: NonogramDifficulty): string {
  return clockLabel(ANTE_UP_NONOGRAM_TIERS[id].rankedTimeLimitMs);
}

const NO_AUTO_CROSS_RULE = "Auto-cross is off. Cross your own finished lines.";

const STAKE_RULES = {
  1: [`Medium board (10×10) or bigger. Medium runs ${rankedClock("medium")}.`],
  2: [`Hard board (15×15) or bigger. Hard runs ${rankedClock("hard")}.`, NO_AUTO_CROSS_RULE],
  3: [
    `Expert (20×20, ${rankedClock("expert")}) or Master (25×25, ${rankedClock("master")}) only.`,
    NO_AUTO_CROSS_RULE,
  ],
} as const;

function lineDone(entry: readonly boolean[]): boolean {
  return entry.length > 0 && entry.every(Boolean);
}

const NO_CELEBRATION = { cells: [] as readonly number[], combo: false };

export function AnteUpNonogram() {
  const [difficulty, setDifficulty] = useState<NonogramDifficulty>("easy");
  const [wager, setWager] = useWager();
  const [autoCross, setAutoCross] = useState(true);
  const [tool, setTool] = useState<NonogramTool>("fill");
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [cursor, setCursor] = useState(0);
  const [beatBest, setBeatBest] = useState(false);
  const [celebrate, setCelebrate] = useFlash(NO_CELEBRATION, 500);
  const doneLines = useRef<Set<string> | null>(null);

  const best = useSyncExternalStore(
    subscribeBests,
    () => readBest(difficulty),
    () => null,
  );
  const recordedWin = useRef<string | null>(null);

  const recordBest = useCallback((next: AnteUpNonogramSnapshot | null) => {
    if (next?.status !== "won" || recordedWin.current === next.id) return;
    recordedWin.current = next.id;
    const previous = readBest(next.difficulty);
    if (previous !== null && next.elapsedMs >= previous) return;
    writeBest(next.difficulty, next.elapsedMs);
    setBeatBest(previous !== null);
  }, []);

  const solo = useSoloAttempt<AnteUpNonogramSnapshot>("/api/ante-up-nonogram", { clock: "always", onAdmit: recordBest });
  const { attempt, active, busy, clockMs, move, play, sequence } = solo;

  const sendAction = useCallback(async (item: PendingAction): Promise<boolean> => {
    const mistakes = sequence.latest()?.board.mistakes ?? 0;
    const reply = await move(
      item.kind === "stroke" ? { action: "stroke", indexes: item.indexes, mark: item.mark } : { action: item.kind },
    );
    if (!reply?.ok || !reply.attempt) return false;
    if (item.kind === "stroke" && reply.attempt.board.mistakes > mistakes) buzz([28, 40, 28]);
    return true;
  }, [move, sequence]);

  const { pending, push: pushAction, clear: clearPending } = useActionQueue<PendingAction>(sequence, sendAction);

  const queueStroke = useCallback((indexes: number[], mark: NonogramMark) => {
    if (indexes.length > 0) pushAction({ kind: "stroke", indexes, mark });
  }, [pushAction]);

  const strokeQueued = pending.some((item) => item.kind === "stroke");

  const board = attempt?.board ?? null;
  const size = board?.size ?? 0;

  const lastPointerType = useRef<string | null>(null);

  const drag = useRef<{
    mark: NonogramMark;
    from: number;
    to: number;
    axis: "row" | "col" | null;
  } | null>(null);
  const [paint, setPaint] = useState<{ cells: readonly number[]; mark: NonogramMark } | null>(null);

  const runBetween = useCallback((from: number, to: number, axis: "row" | "col" | null): number[] => {
    if (axis === null || from === to) return [from];
    const cells: number[] = [];
    if (axis === "row") {
      const row = Math.floor(from / size);
      const a = Math.min(from % size, to % size);
      const b = Math.max(from % size, to % size);
      for (let col = a; col <= b; col += 1) cells.push(row * size + col);
    } else {
      const col = from % size;
      const a = Math.min(Math.floor(from / size), Math.floor(to / size));
      const b = Math.max(Math.floor(from / size), Math.floor(to / size));
      for (let row = a; row <= b; row += 1) cells.push(row * size + col);
    }
    return cells;
  }, [size]);

  const operationAt = useCallback((index: number, current: string): NonogramMark | null => {
    if (current === MARK_FILLED) return null;
    if (tool === "cross") return current === MARK_CROSSED ? "clear" : "cross";
    return current === MARK_CROSSED ? "clear" : "fill";
  }, [tool]);

  const beginDrag = useCallback((index: number, current: string) => {
    if (!active || tool === "pan") return;
    const mark = operationAt(index, current);
    if (mark === null) return;
    drag.current = { mark, from: index, to: index, axis: null };
    setPaint({ cells: [index], mark });
    if (mark === "fill") play("ui"); else tapSound();
  }, [active, operationAt, play, tool]);

  const extendDrag = useCallback((index: number) => {
    const current = drag.current;
    if (!current || index === current.to) return;

    let axis = current.axis;
    if (axis === null) {
      const dr = Math.abs(Math.floor(index / size) - Math.floor(current.from / size));
      const dc = Math.abs((index % size) - (current.from % size));
      if (dr === 0 && dc === 0) return;
      axis = dc >= dr ? "row" : "col";
    }
    if (axis === "row" && Math.floor(index / size) !== Math.floor(current.from / size)) return;
    if (axis === "col" && index % size !== current.from % size) return;

    drag.current = { ...current, axis, to: index };
    setPaint({ cells: runBetween(current.from, index, axis), mark: current.mark });
  }, [runBetween, size]);

  const endDrag = useCallback(() => {
    const current = drag.current;
    drag.current = null;
    setPaint(null);
    if (!current) return;
    queueStroke(runBetween(current.from, current.to, current.axis), current.mark);
  }, [queueStroke, runBetween]);

  useEffect(() => {
    if (!active) return;
    const stop = () => endDrag();
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [active, endDrag]);

  // Touch pointers stay captured by the square they started on, so the one under the finger is looked up.
  const onGridPointerMove = useCallback((event: React.PointerEvent) => {
    if (!drag.current) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const cell = target?.closest<HTMLElement>("[data-ng-index]");
    if (!cell) return;
    const index = Number(cell.dataset.ngIndex);
    if (Number.isInteger(index)) extendDrag(index);
  }, [extendDrag]);

  const start = () => {
    if (!solo.start({ difficulty, wager, autoCross })) return;
    setTool("fill");
    setCursor(0);
    setBeatBest(false);
    clearPending();
  };

  const undo = () => {
    if (!attempt || !active || !(board?.canUndo || strokeQueued)) return;
    tapSound();
    pushAction({ kind: "undo" });
  };

  const hint = () => {
    if (!attempt || !active) return;
    selectSound();
    pushAction({ kind: "hint" });
  };

  const playAgain = () => {
    solo.setAttempt(null);
    setTool("fill");
    setBeatBest(false);
    clearPending();
  };

  const marks = useMemo(() => {
    if (!board) return "";
    if (pending.length === 0 && paint === null) return board.marks;
    const cells = [...board.marks];
    const apply = (indexes: readonly number[], mark: NonogramMark) => {
      for (const index of indexes) {
        if (cells[index] === MARK_FILLED) continue;
        if (mark === "fill" && cells[index] === MARK_CROSSED) continue;
        cells[index] = mark === "fill" ? MARK_FILLED : mark === "cross" ? MARK_CROSSED : MARK_UNKNOWN;
      }
    };
    for (const item of pending) if (item.kind === "stroke") apply(item.indexes, item.mark);
    if (paint) apply(paint.cells, paint.mark);
    return cells.join("");
  }, [board, pending, paint]);

  const progress = useMemo(
    () => (board ? nonogramClueProgress(marks, board.size, board.clues) : null),
    [board, marks],
  );

  const filled = useMemo(() => {
    let count = 0;
    for (const mark of marks) if (mark === MARK_FILLED) count += 1;
    return count;
  }, [marks]);

  useEffect(() => {
    if (!board) {
      doneLines.current = null;
      return;
    }
    const trueProgress = nonogramClueProgress(board.marks, board.size, board.clues);
    const now = new Set<string>();
    for (let row = 0; row < board.size; row += 1) if (lineDone(trueProgress.rows[row])) now.add(`r${row}`);
    for (let col = 0; col < board.size; col += 1) if (lineDone(trueProgress.cols[col])) now.add(`c${col}`);

    const before = doneLines.current;
    doneLines.current = now;
    if (!before) return;

    const newlyDone = [...now].filter((key) => !before.has(key));
    if (newlyDone.length === 0) return;

    const cells = new Set<number>();
    for (const key of newlyDone) {
      const n = Number(key.slice(1));
      if (key[0] === "r") for (let col = 0; col < board.size; col += 1) cells.add(n * board.size + col);
      else for (let row = 0; row < board.size; row += 1) cells.add(row * board.size + n);
    }
    const isCombo = newlyDone.length > 1;
    if (isCombo) comboSound(); else clearSound();
    setCelebrate({ cells: [...cells].sort((a, b) => a - b), combo: isCombo });
  }, [board, setCelebrate]);

  const tier = ANTE_UP_NONOGRAM_TIERS[difficulty];
  const stakeProblem = anteUpStakeProblem("nonogram", difficulty, wager);
  const autoCrossAllowed = anteUpNonogramAutoCrossAllowed(wager);

  const zoom = ZOOM_STEPS[zoomIndex];
  const cellPx = Math.round((CELL_PX[size] ?? 24) * zoom);
  const cursorRow = size > 0 ? Math.floor(cursor / size) : 0;
  const cursorCol = size > 0 ? cursor % size : 0;

  const onGridKeyDown = (event: React.KeyboardEvent) => {
    if (!board) return;
    const moves: Record<string, number> = {
      ArrowUp: -size,
      ArrowDown: size,
      ArrowLeft: -1,
      ArrowRight: 1,
    };
    const delta = moves[event.key];
    if (delta !== undefined) {
      const next = cursor + delta;
      const sameRow = Math.abs(delta) === 1 && Math.floor(next / size) === Math.floor(cursor / size);
      if (next < 0 || next >= size * size || (Math.abs(delta) === 1 && !sameRow)) return;
      event.preventDefault();
      setCursor(next);
      const cell = document.querySelector<HTMLElement>(`[data-ng-index="${next}"]`);
      cell?.focus();
      return;
    }
    if (event.key.toLowerCase() === "x" && active) {
      event.preventDefault();
      const mark = marks[cursor] === MARK_CROSSED ? "clear" : "cross";
      if (marks[cursor] !== MARK_FILLED) { tapSound(); queueStroke([cursor], mark); }
      return;
    }
    if (event.key.toLowerCase() === "u" && active) {
      event.preventDefault();
      undo();
    }
  };

  return (
    <SoloShell
      solo={solo}
      wallet={solo.loaded ? undefined : "—"}
      helpTitle="Nonogram"
      help={
        <>
          <p>
            The numbers down the side and across the top are the answer. Each one is the
            length of a run of filled squares in that line, in order, with at least one gap
            between runs. A row reading &ldquo;3 1&rdquo; has three filled squares, then a gap,
            then one more, somewhere along its length. Work out where they have to sit, fill
            them in, and a picture comes out.
          </p>
          <p>
            Tap a square to fill it, or <strong>drag to paint a whole run at once</strong> —
            the drag locks to the row or column you started along. Switch to Cross to mark
            squares you have worked out are empty; crosses are your own notation, are never
            scored, and can be rubbed out by dragging back over them. A clue number dims once
            your marks have pinned that run down, and finished lines cross themselves off
            unless you turned that off before dealing.
          </p>
          <p>
            Only a wrong <em>fill</em> costs you, and a drag that runs past the end of a run
            stops there — one bad drag is one mistake, not ten. Every board here can be
            finished by logic alone, so nothing comes down to a guess, and the mistake budget
            is small because of it. A hint fills in one square of the picture and costs a
            mistake; you cannot spend your last one on it. Undo takes back your last stroke,
            but never a square the board has already proved.
          </p>
          <p>
            The clock starts on your first square. Fill every square in the picture before it
            runs out and you win; run out of time, spend the budget, or resign, and the wager
            is gone. Bigger boards run a longer clock, allow more mistakes and pay more on a
            win. Bigger stakes need bigger boards: 10k and up plays Medium or bigger, 100k Hard
            or bigger, and 1M Expert or Master. From 10k the clocks are tighter, and from 100k
            finished lines are not crossed for you.
          </p>
        </>
      }
    >
      {!attempt || !board || !progress ? (
        <SoloLobby
          solo={solo}
          title="Nonogram, against the clock"
          blurb={
            <>
              Read the numbers, draw the picture. Every board can be finished by logic alone,
              so nothing here comes down to a guess. Cash out up to {ANTE_UP_NONOGRAM_TIERS.master.multiplier}x.
            </>
          }
          tiers={
            <>
              <TierPicker
                game="nonogram"
                label="Board size"
                className="ng-difficulties"
                tiers={NONOGRAM_DIFFICULTIES.map(({ id, label, size: side, mistakes }) => ({
                  id,
                  label,
                  lines: [
                    `${side}×${side} · ${mistakes} mistakes`,
                    `${clockLabel(anteUpNonogramTimeLimitMs(id, wager))} · ${ANTE_UP_NONOGRAM_TIERS[id].multiplier}x`,
                  ],
                }))}
                value={difficulty}
                wager={wager}
                onPick={setDifficulty}
              />
              {best !== null && (
                <p className="ng-best">
                  Your best {capitalized(difficulty)}: <strong>{formatDuration(best)}</strong>
                </p>
              )}
            </>
          }
          wager={wager}
          onWager={(next) => {
            setWager(next);
            setDifficulty((current) => tierForStake("nonogram", current, next));
          }}
          rules={STAKE_RULES}
          beforeVerdict={
            <label className={clsx("ng-option", !autoCrossAllowed && "ng-option-off")}>
              <input
                type="checkbox"
                checked={autoCross && autoCrossAllowed}
                disabled={!autoCrossAllowed}
                onChange={(event) => { selectSound(); setAutoCross(event.target.checked); }}
              />
              <span>
                <strong>Cross finished lines for me</strong>
                <small>
                  {autoCrossAllowed
                    ? "Once your fills satisfy a line, the rest of it is crossed off. Turn it off for the paper experience."
                    : "Off at 100k and up. You cross your own lines, as on paper."}
                </small>
              </span>
            </label>
          }
          free="Free practice — no payout on a clear, but nothing at risk either."
          staked={
            stakeProblem ??
            `Finish ${capitalized(difficulty)} inside ${clockLabel(anteUpNonogramTimeLimitMs(difficulty, wager))} and cash out ${Math.round(wager * tier.multiplier).toLocaleString()} Gold (${tier.multiplier}x). Spend the mistake budget, or run out of time, and the wager is gone.`
          }
          blocked={stakeProblem && "Pick a bigger board"}
          onStart={start}
        />
      ) : (
        <div className="duel-match ante-match ng-match">
          <div className="duel-scoreline ante-scoreline ng-scoreline">
            <span
              className={clsx("ng-mistakes", board.mistakes > 0 && "ng-mistakes-spent")}
              aria-label={`${board.mistakeLimit - board.mistakes} mistakes left`}
            >
              <X size={13} aria-hidden="true" />
              <strong>{board.mistakeLimit - board.mistakes}</strong>
            </span>
            <span
              className={clsx(
                "ante-clock",
                active && solo.deadline !== null && clockMs < 60_000 && "ng-clock-low",
              )}
              aria-live="polite"
            >
              {formatDuration(clockMs)}
            </span>
            <SoloPot wager={attempt.wager} payout={active ? Math.round(attempt.wager * attempt.multiplier) : attempt.payout} />
          </div>

          <div
            className="ng-progress-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={board.filledTotal}
            aria-valuenow={filled}
            aria-label="Squares of the picture filled in"
          >
            <span style={{ width: `${(filled / Math.max(1, board.filledTotal)) * 100}%` }} />
          </div>

          <div className={clsx("ng-frame", tool === "pan" && "ng-frame-panning")}>
            <div
              className={clsx("ng-grid", tool === "pan" && "ng-grid-pan", celebrate.combo && "ng-grid-combo")}
              role="grid"
              aria-label={`Nonogram board, ${board.size} by ${board.size}`}
              onPointerMove={onGridPointerMove}
              onKeyDown={onGridKeyDown}
              style={
                {
                  "--ng-size": board.size,
                  "--ng-cell": `${cellPx}px`,
                  "--ng-row-clues": Math.max(1, ...board.clues.rows.map((clue) => clue.length)),
                  "--ng-col-clues": Math.max(1, ...board.clues.cols.map((clue) => clue.length)),
                } as React.CSSProperties
              }
            >
              <div className="ng-head" role="row">
                <div className="ng-corner" aria-hidden="true" />
                {board.clues.cols.map((clue, col) => (
                  <div
                    key={`col-${col}`}
                    className={clsx(
                      "ng-clue ng-clue-col",
                      lineDone(progress.cols[col]) && "ng-clue-done",
                      col === cursorCol && "ng-clue-lit",
                      (col + 1) % 5 === 0 && col + 1 < board.size && "ng-major-col",
                    )}
                    aria-hidden="true"
                  >
                    {clue.length === 0
                      ? <span className="ng-run-done">0</span>
                      : clue.map((run, i) => (
                          <span key={i} className={clsx(progress.cols[col][i] && "ng-run-done")}>{run}</span>
                        ))}
                  </div>
                ))}
              </div>

              {board.clues.rows.map((clue, row) => (
                <div className="ng-row" key={`row-${row}`} role="row">
                  <div
                    className={clsx(
                      "ng-clue ng-clue-row",
                      lineDone(progress.rows[row]) && "ng-clue-done",
                      row === cursorRow && "ng-clue-lit",
                      (row + 1) % 5 === 0 && row + 1 < board.size && "ng-major-row",
                    )}
                    aria-hidden="true"
                  >
                    {clue.length === 0
                      ? <span className="ng-run-done">0</span>
                      : clue.map((run, i) => (
                          <span key={i} className={clsx(progress.rows[row][i] && "ng-run-done")}>{run}</span>
                        ))}
                  </div>

                  {Array.from({ length: board.size }, (_, col) => {
                    const index = row * board.size + col;
                    const cell = marks[index];
                    const missed =
                      board.solution !== null &&
                      board.solution[index] === SOLUTION_FILLED &&
                      cell !== MARK_FILLED;
                    const celebrateOrder = celebrate.cells.indexOf(index);

                    return (
                      <button
                        key={index}
                        type="button"
                        role="gridcell"
                        data-ng-index={index}
                        tabIndex={index === cursor ? 0 : -1}
                        className={clsx(
                          "ng-cell",
                          cell === MARK_FILLED && "ng-cell-filled",
                          cell === MARK_CROSSED && "ng-cell-crossed",
                          cell === MARK_UNKNOWN && "ng-cell-blank",
                          missed && "ng-cell-missed",
                          active && (row === cursorRow || col === cursorCol) && "ng-cell-lit",
                          (col + 1) % 5 === 0 && col + 1 < board.size && "ng-major-col",
                          (row + 1) % 5 === 0 && row + 1 < board.size && "ng-major-row",
                          celebrateOrder !== -1 && "ng-cell-complete",
                        )}
                        style={celebrateOrder !== -1 ? ({ "--ng-complete-i": celebrateOrder } as React.CSSProperties) : undefined}
                        disabled={!active}
                        aria-label={
                          `Row ${row + 1}, column ${col + 1}, ` +
                          (cell === MARK_FILLED ? "filled" : cell === MARK_CROSSED ? "crossed off" : "blank")
                        }
                        onFocus={() => setCursor(index)}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          // A touch long press fires this after the press already painted the square.
                          if (lastPointerType.current === "touch") return;
                          if (!active || cell === MARK_FILLED) return;
                          tapSound();
                          queueStroke([index], cell === MARK_CROSSED ? "clear" : "cross");
                        }}
                        onPointerDown={(event) => {
                          lastPointerType.current = event.pointerType;
                          setCursor(index);
                          if (event.button === 2) return;
                          beginDrag(index, cell);
                        }}
                        onPointerEnter={() => extendDrag(index)}
                        onClick={(event) => {
                          // detail 0 is a keyboard press; pointer taps were handled by the drag.
                          if (event.detail !== 0 || !active || tool === "pan") return;
                          const mark = operationAt(index, cell);
                          if (mark === null) return;
                          if (mark === "fill") play("ui"); else tapSound();
                          queueStroke([index], mark);
                        }}
                      >
                        {cell === MARK_CROSSED && <X size={Math.max(8, Math.round(cellPx * 0.42))} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {solo.settled ? (
            <SoloResult
              round={attempt}
              won="Picture finished"
              lost={board.mistakes >= board.mistakeLimit ? "Out of mistakes" : "Gave up"}
              picture={
                <>
                  {board.solution && (
                    <div
                      className="ng-reveal"
                      style={{ "--ng-reveal-size": board.size } as React.CSSProperties}
                      aria-hidden="true"
                    >
                      {[...board.solution].map((cell, index) => (
                        <span key={index} className={cell === SOLUTION_FILLED ? "ng-reveal-on" : undefined} />
                      ))}
                    </div>
                  )}
                  {board.title && <p className="ng-reveal-name">{board.title}</p>}
                </>
              }
              detail={
                <>
                  {formatDuration(clockMs)} · {capitalized(attempt.difficulty)} ·{" "}
                  {board.filled} of {board.filledTotal} squares
                  {board.hints > 0 && ` · ${board.hints} hint${board.hints === 1 ? "" : "s"}`}
                </>
              }
              onPlayAgain={playAgain}
            >
              {beatBest && <span className="ng-record">New personal best</span>}
            </SoloResult>
          ) : (
            <>
              <div className="ng-toolbar">
                <div className="ng-tools" role="group" aria-label="Tool">
                  <button
                    type="button"
                    className={clsx("ng-tool", tool === "fill" && "ng-tool-active")}
                    aria-pressed={tool === "fill"}
                    onClick={() => { selectSound(); setTool("fill"); }}
                  >
                    <Pencil size={13} aria-hidden="true" /> Fill
                  </button>
                  <button
                    type="button"
                    className={clsx("ng-tool", tool === "cross" && "ng-tool-active")}
                    aria-pressed={tool === "cross"}
                    onClick={() => { selectSound(); setTool("cross"); }}
                  >
                    <X size={13} aria-hidden="true" /> Cross
                  </button>
                  <button
                    type="button"
                    className={clsx("ng-tool", tool === "pan" && "ng-tool-active")}
                    aria-pressed={tool === "pan"}
                    title="Drag the board around instead of marking it"
                    onClick={() => { selectSound(); setTool("pan"); }}
                  >
                    <Move size={13} aria-hidden="true" /> Pan
                  </button>
                </div>

                <div className="ng-zoom" role="group" aria-label="Zoom">
                  <button
                    type="button"
                    className="ng-icon-button"
                    aria-label="Smaller squares"
                    disabled={zoomIndex === 0}
                    onClick={() => { tapSound(); setZoomIndex((i) => Math.max(0, i - 1)); }}
                  >
                    <ZoomOut size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="ng-icon-button"
                    aria-label="Bigger squares"
                    disabled={zoomIndex === ZOOM_STEPS.length - 1}
                    onClick={() => { tapSound(); setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1)); }}
                  >
                    <ZoomIn size={14} aria-hidden="true" />
                  </button>
                </div>

                <div className="ng-helpers">
                  <button
                    type="button"
                    className="ng-icon-button"
                    disabled={busy || !(board.canUndo || strokeQueued)}
                    aria-label="Undo the last stroke"
                    onClick={undo}
                  >
                    <Undo2 size={14} aria-hidden="true" /> Undo
                  </button>
                  <button
                    type="button"
                    className="ng-icon-button ng-hint"
                    disabled={busy || board.mistakes + 1 >= board.mistakeLimit}
                    title="Fills in one square of the picture. Costs a mistake."
                    onClick={hint}
                  >
                    <Lightbulb size={14} aria-hidden="true" /> Hint
                  </button>
                </div>
              </div>

              <p className="ms-hint ng-hint-line">
                {tool === "pan"
                  ? "Drag to move the board. Switch back to Fill or Cross to mark it."
                  : tool === "cross"
                    ? "Drag to cross off a run. Crosses cost nothing — drag back over one to rub it out."
                    : "Drag along a row or column to fill a whole run. Use the Cross tool, or a right-click, to cross off."}
              </p>

              <GiveUp disabled={busy} onClick={() => solo.resign()} />
            </>
          )}
        </div>
      )}
    </SoloShell>
  );
}
