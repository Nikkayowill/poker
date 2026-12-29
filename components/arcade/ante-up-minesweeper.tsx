"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Bomb, Flag } from "lucide-react";
import { GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell, TierPicker, capitalized, clockLabel, useWager } from "@/components/arcade/solo-ui";
import { useFlash, useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { anteUpStakeProblem, tierForStake } from "@/lib/arcade/ante-up-stakes";
import { clearSound, comboSound, selectSound, tapSound } from "@/lib/audio/ui-sounds";
import {
  ANTE_UP_MINESWEEPER_TIERS,
  anteUpMinesweeperTimeLimitMs,
  type AnteUpMinesweeperSnapshot,
} from "@/lib/arcade/ante-up-minesweeper";
import {
  CELL_EXPLODED,
  CELL_HIDDEN,
  CELL_MINE,
  CELL_WRONG_FLAG,
  MINESWEEPER_DIFFICULTIES,
  minesweeperConfig,
  type MinesweeperDifficulty,
} from "@/lib/arcade/puzzles/minesweeper";
import { formatDuration } from "@/lib/arcade/puzzles/sudoku";

const LONG_PRESS_MS = 350;

interface PendingMove {
  action: "reveal" | "flag" | "chord";
  index: number;
}

function rankedClock(id: MinesweeperDifficulty): string {
  return clockLabel(ANTE_UP_MINESWEEPER_TIERS[id].rankedTimeLimitMs);
}

const STAKE_RULES = {
  1: [`Intermediate board or harder. Intermediate runs ${rankedClock("intermediate")}.`],
  2: [`Expert board or harder. Expert runs ${rankedClock("expert")}.`],
  3: [`Master board only: ${minesweeperConfig("master").mines} mines in ${rankedClock("master")}.`],
} as const;

const NO_REVEAL = { cells: [] as readonly number[], cascade: false };

export function AnteUpMinesweeper() {
  const [difficulty, setDifficulty] = useState<MinesweeperDifficulty>("beginner");
  const [wager, setWager] = useWager();
  const [flagMode, setFlagMode] = useState(false);
  const [revealed, setRevealed] = useFlash(NO_REVEAL, 420);
  const solo = useSoloAttempt<AnteUpMinesweeperSnapshot>("/api/ante-up-minesweeper", { clock: "always" });
  const { attempt, active, move: sendAction, play, sequence } = solo;

  const pressTimer = useRef<number | null>(null);
  /** Set once a hold has flagged, so the click or context menu that follows does nothing more. */
  const handled = useRef(false);

  const sendMove = useCallback(async ({ action, index }: PendingMove): Promise<boolean> => {
    const before = sequence.latest();
    const reply = await sendAction({ action, index });
    if (!reply) return false;
    if (!reply.ok) return reply.round?.status === "active";
    const cells = reply.attempt?.board.cells;
    if (action === "reveal" && before && cells && !cells.some((cell) => cell === CELL_EXPLODED || cell === CELL_MINE)) {
      const opened = cells.flatMap((cell, i) => (cell >= 0 && before.board.cells[i] === CELL_HIDDEN ? [i] : []));
      if (opened.length > 0) {
        const cascade = opened.length > 1;
        if (cascade) comboSound(); else clearSound();
        setRevealed({ cells: opened, cascade });
      }
    }
    return true;
  }, [sendAction, sequence, setRevealed]);

  const moves = useActionQueue<PendingMove>(sequence, sendMove);

  const view = useMemo(() => {
    const flags = new Set(attempt?.board.flags ?? []);
    const pressed = new Set<number>();
    for (const move of moves.pending) {
      if (move.action !== "flag") pressed.add(move.index);
      else if (attempt?.board.cells[move.index] === CELL_HIDDEN) {
        if (flags.has(move.index)) flags.delete(move.index);
        else flags.add(move.index);
      }
    }
    return { flags, pressed, minesLeft: (attempt?.board.mineCount ?? 0) - flags.size };
  }, [attempt, moves.pending]);

  useEffect(() => () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
  }, []);

  const start = () => {
    if (solo.start({ difficulty, wager })) setFlagMode(false);
  };

  const move = (action: PendingMove["action"], index: number) => {
    if (!attempt || !active) return;
    moves.push({ action, index });
  };

  const flag = (index: number) => {
    if (!attempt || !active || view.pressed.has(index)) return;
    tapSound();
    move("flag", index);
  };

  const tap = (index: number) => {
    if (!attempt || !active) return;
    const cell = attempt.board.cells[index];
    if (cell >= 0) {
      if (cell > 0) { tapSound(); move("chord", index); }
      return;
    }
    if (flagMode) { flag(index); return; }
    if (view.flags.has(index) || view.pressed.has(index)) return;
    play("ui");
    move("reveal", index);
  };

  const beginPress = (index: number) => {
    handled.current = false;
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => {
      handled.current = true;
      flag(index);
    }, LONG_PRESS_MS);
  };

  const endPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  const tier = ANTE_UP_MINESWEEPER_TIERS[difficulty];
  const stakeProblem = anteUpStakeProblem("minesweeper", difficulty, wager);

  return (
    <SoloShell
      solo={solo}
      helpTitle="Minesweeper"
      help={
        <>
          <p>
            Clear every safe square without hitting a mine. Every board here is guaranteed
            solvable by logic alone — the opening click is always safe, and a careful read of
            the numbers never has to come down to a coin-flip guess.
          </p>
          <p>
            Pick beginner, intermediate, expert or master, then wager Gold or play free. The clock
            starts on your first click; clear the board before it runs out and you win. Hit a
            mine, let the clock expire, or resign, and the wager is gone. Harder difficulties
            run a longer clock and pay more on a win. Bigger stakes need bigger boards and
            run tighter clocks: 10k and up plays Intermediate or harder, 100k Expert or harder,
            and 1M Master only.
          </p>
        </>
      }
    >
      {!attempt ? (
        <SoloLobby
          solo={solo}
          title="Minesweeper, against the clock"
          blurb={
            <>
              Every board can be cleared by logic alone — no board here ever comes down to a guess.
              Wager on your own reading of it and cash out up to {ANTE_UP_MINESWEEPER_TIERS.master.multiplier}x.
            </>
          }
          tiers={
            <TierPicker
              game="minesweeper"
              className="ms-difficulties"
              tiers={MINESWEEPER_DIFFICULTIES.map(({ id, label, cols, rows, mines }) => ({
                id,
                label,
                lines: [
                  `${cols}×${rows} · ${mines} mines`,
                  `${clockLabel(anteUpMinesweeperTimeLimitMs(id, wager))} · ${ANTE_UP_MINESWEEPER_TIERS[id].multiplier}x`,
                ],
              }))}
              value={difficulty}
              wager={wager}
              onPick={setDifficulty}
            />
          }
          wager={wager}
          onWager={(next) => {
            setWager(next);
            setDifficulty((current) => tierForStake("minesweeper", current, next));
          }}
          rules={STAKE_RULES}
          free="Free practice — no payout on a clear, but nothing at risk either."
          staked={
            stakeProblem ??
            `Clear ${difficulty} inside ${clockLabel(anteUpMinesweeperTimeLimitMs(difficulty, wager))} and cash out ${Math.round(wager * tier.multiplier).toLocaleString()} Gold (${tier.multiplier}x). Hit a mine, or run out of time, and the wager is gone.`
          }
          blocked={stakeProblem && "Pick a harder board"}
          onStart={start}
        />
      ) : (
        <div className="duel-match ante-match ms-match">
          <div className="duel-scoreline ante-scoreline ms-scoreline">
            <span className="ms-mines" aria-label={`${view.minesLeft} mines left`}>
              <Bomb size={13} aria-hidden="true" />
              <strong>{view.minesLeft}</strong>
            </span>
            <span className="ante-clock" aria-live="polite">
              {formatDuration(solo.clockMs)}
            </span>
            <SoloPot wager={attempt.wager} payout={active ? Math.round(attempt.wager * attempt.multiplier) : attempt.payout} />
          </div>

          <div
            className={clsx("ms-grid", revealed.cascade && "ms-grid-combo")}
            role="grid"
            aria-label="Minesweeper board"
            style={
              {
                "--ms-cols": attempt.board.cols,
                "--ms-rows": attempt.board.rows,
              } as React.CSSProperties
            }
          >
            {attempt.board.cells.map((cell, index) => {
              const row = Math.floor(index / attempt.board.cols) + 1;
              const column = (index % attempt.board.cols) + 1;
              const flagged = view.flags.has(index);
              const open = cell >= 0 && cell <= 8;
              const revealOrder = revealed.cells.indexOf(index);

              return (
                <button
                  key={index}
                  type="button"
                  role="gridcell"
                  className={clsx(
                    "ms-cell",
                    open ? "ms-cell-open" : "ms-cell-hidden",
                    open && cell > 0 && `ms-cell-${cell}`,
                    cell === CELL_EXPLODED && "ms-cell-exploded",
                    cell === CELL_MINE && "ms-cell-mine",
                    cell === CELL_WRONG_FLAG && "ms-cell-wrong-flag",
                    flagged && cell === CELL_HIDDEN && "ms-cell-flagged",
                    !open && view.pressed.has(index) && "ms-cell-pending",
                    revealOrder !== -1 && "ms-cell-revealing",
                  )}
                  style={revealOrder !== -1 ? ({ "--ms-reveal-i": revealOrder } as React.CSSProperties) : undefined}
                  disabled={!active}
                  aria-label={
                    `Row ${row}, column ${column}, ` +
                    (open ? (cell === 0 ? "empty" : `${cell}`) : flagged ? "flagged" : "unopened")
                  }
                  onContextMenu={(event) => {
                    event.preventDefault();
                    endPress();
                    // A touch long press fires this too, after its timer has already flagged.
                    if (handled.current) return;
                    handled.current = true;
                    flag(index);
                  }}
                  onPointerDown={() => beginPress(index)}
                  onPointerUp={endPress}
                  onPointerLeave={endPress}
                  onPointerCancel={endPress}
                  onClick={() => { if (!handled.current) tap(index); }}
                >
                  {cell === CELL_EXPLODED || cell === CELL_MINE ? (
                    <Bomb size={13} aria-hidden="true" />
                  ) : cell === CELL_WRONG_FLAG ? (
                    <Flag size={12} aria-hidden="true" />
                  ) : flagged && !open ? (
                    <Flag size={12} aria-hidden="true" />
                  ) : open && cell > 0 ? (
                    cell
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
              won="Board cleared"
              lost={attempt.board.explodedAt !== null ? "Boom" : "Gave up"}
              detail={<>{formatDuration(solo.clockMs)} · {capitalized(attempt.difficulty)}</>}
              onPlayAgain={() => { solo.setAttempt(null); setFlagMode(false); }}
            />
          ) : (
            <>
              <div className="ms-toolbar">
                <button
                  type="button"
                  className={clsx("ms-flag-toggle", flagMode && "ms-flag-toggle-active")}
                  aria-pressed={flagMode}
                  onClick={() => { selectSound(); setFlagMode((mode) => !mode); }}
                >
                  <Flag size={13} aria-hidden="true" />
                  Flag {flagMode ? "on" : "off"}
                </button>
                <p className="ms-hint">
                  {flagMode
                    ? "Tap a square to flag it."
                    : "Hold a square to flag it. Tap a number to open around it."}
                </p>
              </div>
              <GiveUp disabled={solo.busy} onClick={() => { if (solo.resign()) moves.clear(); }} />
            </>
          )}
        </div>
      )}
    </SoloShell>
  );
}
