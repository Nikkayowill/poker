"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Target } from "lucide-react";
import { GiveUp, SoloLobby, SoloPot, SoloResult, SoloShell, TierPicker, capitalized } from "@/components/arcade/solo-ui";
import { useSoloAttempt } from "@/components/arcade/use-solo-attempt";
import { useActionQueue } from "@/components/shared/use-action-queue";
import { MIN_ANTE_UP_WAGER, anteUpTierAllowed, tierForStake } from "@/lib/arcade/ante-up-stakes";
import { clearSound, comboSound, selectSound, tapSound } from "@/lib/audio/ui-sounds";
import {
  ANTE_UP_BLOCKUDOKU_GRANDMASTER,
  ANTE_UP_BLOCKUDOKU_TIERS,
  anteUpBlockudokuTerms,
  type AnteUpBlockudokuSnapshot,
  type BlockudokuDifficulty,
} from "@/lib/arcade/ante-up-blockudoku";
import {
  GRID_SIDE,
  canPlaceAnywhere,
  canPlaceAt,
  targetCells,
  type BlockudokuClearGroup,
  type BlockudokuShape,
} from "@/lib/arcade/puzzles/blockudoku";
import { formatDuration } from "@/lib/arcade/puzzles/sudoku";

const CLEAR_FLASH_MS = 560;

const LOW_TIME_MS = 30_000;

const DRAG_THRESHOLD_PX = 8;

/** A finger covers what it drags, so a touch drag aims this many cells above it. */
const TOUCH_LIFT_CELLS = 1.6;

const DIFFICULTIES: readonly BlockudokuDifficulty[] = ["casual", "standard", "hardcore"];

interface Anchor {
  row: number;
  col: number;
}

interface PendingPlacement {
  slot: number;
  row: number;
  col: number;
  cells: readonly number[];
}

interface DragState {
  pointerId: number;
  slot: number;
  startX: number;
  startY: number;
  touch: boolean;
  moved: boolean;
}

const { hardcore } = ANTE_UP_BLOCKUDOKU_TIERS;

const STAKE_RULES = {
  1: ["Standard or harder. Five-cell pieces, 3x3 corners, crosses and big Ts join the tray."],
  2: [
    "Hardcore only. U shapes and the solid 3x3 block join the tray.",
    `Score ${hardcore.targetScore.toLocaleString()} in ${formatDuration(hardcore.timeLimitMs)}. Plan all three pieces, not just the next one.`,
  ],
  3: [
    "Grandmaster: Hardcore with no singles or dominoes to patch a gap.",
    `Score ${ANTE_UP_BLOCKUDOKU_GRANDMASTER.targetScore.toLocaleString()} in ${formatDuration(ANTE_UP_BLOCKUDOKU_GRANDMASTER.timeLimitMs)}.`,
  ],
};

function shapeSize(shape: BlockudokuShape): { rows: number; cols: number } {
  let rows = 0;
  let cols = 0;
  for (const [r, c] of shape.cells) {
    rows = Math.max(rows, r + 1);
    cols = Math.max(cols, c + 1);
  }
  return { rows, cols };
}

/** Pieces are aimed by the block nearest their middle, so the cell under the finger is always part of the piece. */
function pivotOf(shape: BlockudokuShape): readonly [number, number] {
  const size = shapeSize(shape);
  const midRow = (size.rows - 1) / 2;
  const midCol = (size.cols - 1) / 2;
  let best = shape.cells[0];
  let bestDistance = Infinity;
  for (const cell of shape.cells) {
    const distance = Math.abs(cell[0] - midRow) + Math.abs(cell[1] - midCol);
    if (distance < bestDistance) {
      best = cell;
      bestDistance = distance;
    }
  }
  return best;
}

function anchorFor(shape: BlockudokuShape, row: number, col: number): Anchor {
  const size = shapeSize(shape);
  const [pivotRow, pivotCol] = pivotOf(shape);
  const top = row - pivotRow;
  const left = col - pivotCol;
  return {
    row: Math.min(Math.max(top, 0), GRID_SIDE - size.rows),
    col: Math.min(Math.max(left, 0), GRID_SIDE - size.cols),
  };
}

function fullLines(board: readonly number[]): Set<number> {
  return new Set(clearGroups(board).flatMap((group) => group.cells));
}

function clearGroups(board: readonly number[]): BlockudokuClearGroup[] {
  const groups: BlockudokuClearGroup[] = [];
  for (let i = 0; i < GRID_SIDE; i += 1) {
    const row: number[] = [];
    const col: number[] = [];
    const box: number[] = [];
    for (let j = 0; j < GRID_SIDE; j += 1) {
      row.push(i * GRID_SIDE + j);
      col.push(j * GRID_SIDE + i);
      const r = Math.floor(i / 3) * 3 + Math.floor(j / 3);
      const c = (i % 3) * 3 + (j % 3);
      box.push(r * GRID_SIDE + c);
    }
    if (row.every((index) => board[index] === 1)) groups.push({ kind: "row", index: i, cells: row });
    if (col.every((index) => board[index] === 1)) groups.push({ kind: "column", index: i, cells: col });
    if (box.every((index) => board[index] === 1)) groups.push({ kind: "box", index: i, cells: box });
  }
  return groups;
}

function clearGroupLabel(group: Pick<BlockudokuClearGroup, "kind" | "index">): string {
  const label = group.kind === "row" ? "ROW" : group.kind === "column" ? "COLUMN" : "BOX";
  return `${label} ${group.index + 1}`;
}

function isShadedBox(index: number): boolean {
  const boxRow = Math.floor(Math.floor(index / GRID_SIDE) / 3);
  const boxCol = Math.floor((index % GRID_SIDE) / 3);
  return (boxRow + boxCol) % 2 === 1;
}

function PieceGlyph({ shape }: { shape: BlockudokuShape }) {
  const size = shapeSize(shape);
  const filled = new Set(shape.cells.map(([r, c]) => r * size.cols + c));
  return (
    <span
      className="bk-piece"
      style={
        {
          "--bk-piece-cols": size.cols,
          "--bk-piece-rows": size.rows,
          "--bk-piece-span": Math.max(size.rows, size.cols),
        } as React.CSSProperties
      }
    >
      {Array.from({ length: size.rows * size.cols }, (_, index) => (
        <span key={index} className={filled.has(index) ? "bk-piece-block" : undefined} />
      ))}
    </span>
  );
}

export function AnteUpBlockudoku() {
  const [difficulty, setDifficulty] = useState<BlockudokuDifficulty>("casual");
  const [wager, setWager] = useState<number>(MIN_ANTE_UP_WAGER);
  const [selected, setSelected] = useState<number | null>(null);
  const [aim, setAim] = useState<Anchor | null>(null);
  const [dragging, setDragging] = useState(false);
  const [clearing, setClearing] = useState<readonly number[]>([]);
  const [clearingKinds, setClearingKinds] = useState<Record<number, BlockudokuClearGroup["kind"]>>({});
  const [clearCue, setClearCue] = useState<{ groups: readonly BlockudokuClearGroup[]; streak: number; key: number } | null>(null);
  const [combo, setCombo] = useState(false);
  const [gain, setGain] = useState<{ points: number; key: number } | null>(null);

  const solo = useSoloAttempt<AnteUpBlockudokuSnapshot>("/api/ante-up-blockudoku", { clock: "always" });
  const { attempt, active, busy, clockMs, isSending, move, play, sequence } = solo;

  const gridRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<DragState | null>(null);
  /** Set when a drag ends, so the click the browser sends after it does not also select the piece. */
  const swallowClick = useRef(false);
  const clearTimer = useRef<number | null>(null);
  const clearCueKey = useRef(0);

  const sendPlace = useCallback(async ({ slot, row, col }: PendingPlacement): Promise<boolean> => {
    const before = sequence.latest();
    const reply = await move({ action: "place", slot, row, col });
    if (!reply?.ok) return false;
    const next = reply.attempt;
    if (!next) return true;
    const points = before ? next.board.score - before.board.score : 0;
    if (points > 0) setGain({ points, key: next.version });
    if (next.board.lastClearGroups.length > 0) {
      setClearCue({ groups: next.board.lastClearGroups, streak: next.board.streak, key: next.version });
    }
    return true;
  }, [move, sequence]);

  const placements = useActionQueue<PendingPlacement>(sequence, sendPlace);

  const view = useMemo(() => {
    if (!attempt) return null;
    const board = attempt.board.board.slice();
    const inventory = attempt.board.inventory.slice();
    const placed = new Set<number>();
    for (const move of placements.pending) {
      for (const index of move.cells) {
        board[index] = 1;
        placed.add(index);
      }
      for (const index of fullLines(board)) {
        board[index] = 0;
        placed.delete(index);
      }
      inventory[move.slot] = null;
    }
    const dealing = placements.pending.length > 0 && inventory.every((piece) => piece === null);
    return { board, inventory, placed, dealing };
  }, [attempt, placements.pending]);

  useEffect(() => () => {
    if (clearTimer.current !== null) window.clearTimeout(clearTimer.current);
  }, []);

  const board = view?.board ?? null;
  const inventory = view?.inventory ?? null;
  const selectedShape = selected !== null && inventory ? inventory[selected] ?? null : null;

  const liveSelection = active && selectedShape !== null;

  const ghost = useMemo(() => {
    if (!liveSelection || !board || !selectedShape || !aim) return null;
    const cells = targetCells(selectedShape, aim.row, aim.col) ?? [];
    const legal = canPlaceAt(board, selectedShape, aim.row, aim.col);
    let completes: ReadonlySet<number> = new Set();
    if (legal) {
      const after = board.slice();
      for (const index of cells) after[index] = 1;
      completes = fullLines(after);
    }
    return { cells: new Set(cells), legal, completes, anchor: aim };
  }, [liveSelection, board, selectedShape, aim]);

  const clearAim = () => {
    setSelected(null);
    setAim(null);
  };
  const clearFlash = () => {
    setClearing([]);
    setClearingKinds({});
    setClearCue(null);
  };

  const start = () => {
    if (!solo.start({ difficulty, wager })) return;
    clearAim();
    clearFlash();
    placements.clear();
  };

  const place = (slot: number, anchor: Anchor) => {
    if (!active || isSending() || !board || !inventory) return;
    const shape = inventory[slot];
    if (!shape || !canPlaceAt(board, shape, anchor.row, anchor.col)) return;

    const cells = targetCells(shape, anchor.row, anchor.col) ?? [];
    const after = board.slice();
    for (const index of cells) after[index] = 1;
    const groups = clearGroups(after);
    const cleared = new Set(groups.flatMap((group) => group.cells));

    play("ui");
    clearAim();
    placements.push({ slot, row: anchor.row, col: anchor.col, cells });
    if (cleared.size > 0) {
      const order = Array.from(cleared).sort((a, b) => a - b);
      const isCombo = order.length > GRID_SIDE;
      if (isCombo) comboSound(); else clearSound();
      setClearing(order);
      setClearingKinds(Object.fromEntries(groups.flatMap((group) => group.cells.map((index) => [index, group.kind]))));
      setClearCue({ groups, streak: (attempt?.board.streak ?? 0) + 1, key: ++clearCueKey.current });
      setCombo(isCombo);
      if (clearTimer.current !== null) window.clearTimeout(clearTimer.current);
      clearTimer.current = window.setTimeout(() => {
        clearFlash();
        setCombo(false);
      }, CLEAR_FLASH_MS);
    }
  };

  const selectSlot = (slot: number) => {
    if (!active || !inventory?.[slot]) return;
    selectSound();
    setSelected((current) => (current === slot ? null : slot));
    setAim(null);
  };

  const tapCell = (index: number) => {
    if (!active || !selectedShape || selected === null) return;
    const next = anchorFor(selectedShape, Math.floor(index / GRID_SIDE), index % GRID_SIDE);
    const sameAim = ghost !== null && ghost.anchor.row === next.row && ghost.anchor.col === next.col;
    if (ghost && ghost.legal && (ghost.cells.has(index) || sameAim)) {
      place(selected, ghost.anchor);
      return;
    }
    tapSound();
    setAim(next);
  };

  const hoverCell = (index: number, pointerType: string) => {
    if (pointerType !== "mouse" || !selectedShape || drag.current) return;
    setAim(anchorFor(selectedShape, Math.floor(index / GRID_SIDE), index % GRID_SIDE));
  };

  const cellAtPoint = (x: number, y: number): Anchor | null => {
    const grid = gridRef.current;
    if (!grid) return null;
    const rect = grid.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
    const size = rect.width / GRID_SIDE;
    return {
      row: Math.min(GRID_SIDE - 1, Math.floor((y - rect.top) / size)),
      col: Math.min(GRID_SIDE - 1, Math.floor((x - rect.left) / size)),
    };
  };

  const onTrayPointerDown = (slot: number, event: React.PointerEvent<HTMLButtonElement>) => {
    swallowClick.current = false;
    if (!active || !inventory?.[slot]) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    drag.current = {
      pointerId: event.pointerId,
      slot,
      startX: event.clientX,
      startY: event.clientY,
      touch: event.pointerType !== "mouse",
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onTrayPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId || !inventory) return;
    const shape = inventory[state.slot];
    if (!shape) return;
    if (!state.moved) {
      const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
      if (distance < DRAG_THRESHOLD_PX) return;
      state.moved = true;
      setDragging(true);
      setSelected(state.slot);
    }
    const grid = gridRef.current;
    const lift = state.touch && grid
      ? (grid.getBoundingClientRect().width / GRID_SIDE) * TOUCH_LIFT_CELLS
      : 0;
    const cell = cellAtPoint(event.clientX, event.clientY - lift);
    setAim(cell ? anchorFor(shape, cell.row, cell.col) : null);
  };

  const endDrag = (event: React.PointerEvent<HTMLButtonElement>, drop: boolean) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!state.moved) return;
    swallowClick.current = true;
    setDragging(false);
    if (drop && ghost && ghost.legal) {
      place(state.slot, ghost.anchor);
    } else {
      setAim(null);
    }
  };

  const onTrayClick = (slot: number) => {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    selectSlot(slot);
  };

  const resign = () => {
    if (placements.queued().length === 0 && solo.resign()) clearAim();
  };

  const terms = anteUpBlockudokuTerms(difficulty, wager);

  const jammed =
    attempt?.status === "lost" &&
    board !== null &&
    !(inventory ?? []).some((piece) => piece !== null && canPlaceAnywhere(board, piece));

  const lowTime = active && solo.deadline !== null && clockMs <= LOW_TIME_MS;
  const progress = attempt ? Math.min(1, attempt.board.score / attempt.targetScore) : 0;
  const placedSet = view?.placed ?? new Set<number>();

  return (
    <SoloShell
      solo={solo}
      leaveMessage="Your wager is still in play on this board. Leaving won't give it up. Come back to finish, or use Give Up to settle it now."
      playingClass="bk-shell-playing"
      helpTitle="Blockudoku"
      help={
        <>
          <p>
            Drop the three pieces from your tray onto the 9×9 board. Fill a whole row, column or
            3×3 box and it clears. Clearing several at once scores far more than clearing them one
            at a time. You get three new pieces once all three are placed.
          </p>
          <p>
            Tap a piece, tap the board to aim it, then tap the shaded shape to drop it. You can
            also drag a piece straight onto the board.
          </p>
          <p>
            Pick a difficulty, then wager Gold or play free. The clock starts on your first piece.
            Reach the target score before time runs out and you win. If no piece in your tray fits
            anywhere, the board is jammed and the round ends.
          </p>
        </>
      }
    >
      {!attempt ? (
        <SoloLobby
          solo={solo}
          title="Blockudoku, against the clock"
          blurb={
            <>
              Drop shapes, clear rows, columns and boxes. Hit the target score before the board
              jams or the clock runs out, and cash out up to {ANTE_UP_BLOCKUDOKU_TIERS.hardcore.multiplier}x.
            </>
          }
          tiers={
            <TierPicker
              game="blockudoku"
              lockClass="bk-tier-locked"
              tiers={DIFFICULTIES.map((id) => {
                const tier = anteUpBlockudokuTerms(id, wager);
                return {
                  id,
                  label: tier === ANTE_UP_BLOCKUDOKU_GRANDMASTER ? "Grandmaster" : capitalized(id),
                  lines: [
                    `Score ${tier.targetScore.toLocaleString()}`,
                    `${Math.round(tier.timeLimitMs / 60_000)} min · ${tier.multiplier}x`,
                  ],
                };
              })}
              value={difficulty}
              wager={wager}
              onPick={setDifficulty}
            />
          }
          wager={wager}
          onWager={(next) => {
            setWager(next);
            setDifficulty((current) => tierForStake("blockudoku", current, next));
          }}
          rules={STAKE_RULES}
          free="Free practice. No payout on a win, but nothing at risk either."
          staked={`Score ${terms.targetScore.toLocaleString()} inside ${Math.round(terms.timeLimitMs / 60_000)} minutes and cash out ${Math.round(wager * terms.multiplier).toLocaleString()} Gold (${terms.multiplier}x). Jam the board or run out of time and the wager is gone.`}
          blocked={anteUpTierAllowed("blockudoku", difficulty, wager) ? null : "Pick a harder board"}
          onStart={start}
        />
      ) : (
        <div className="duel-match ante-match bk-match">
          <div className="duel-scoreline ante-scoreline bk-scoreline">
            <span
              className="bk-score"
              aria-label={`Score ${attempt.board.score} of ${attempt.targetScore}`}
            >
              <Target size={13} aria-hidden="true" />
              <strong>{attempt.board.score.toLocaleString()}</strong>
              <small>/ {attempt.targetScore.toLocaleString()}</small>
              {attempt.board.streak > 0 && <span className="bk-streak">STREAK ×{attempt.board.streak}</span>}
              {gain && (
                <span key={gain.key} className="bk-gain" aria-hidden="true">+{gain.points}</span>
              )}
            </span>
            <span className={clsx("ante-clock", lowTime && "bk-clock-low")} aria-live="polite">
              {formatDuration(clockMs)}
            </span>
            <SoloPot wager={attempt.wager} payout={Math.round(attempt.wager * attempt.multiplier)} />
          </div>
          <div className="bk-progress" aria-hidden="true">
            <span style={{ width: `${progress * 100}%` }} />
          </div>

          {clearCue && (
            <div key={clearCue.key} className={clsx("bk-clear-cue", clearCue.groups.length > 1 && "bk-clear-cue-combo")} role="status">
              <strong>{clearCue.groups.length > 1 ? `COMBO ×${clearCue.groups.length}` : "CLEAR"}</strong>
              <span>{clearCue.groups.map(clearGroupLabel).join(" + ")}</span>
              {clearCue.streak > 1 && <small>STREAK ×{clearCue.streak}</small>}
            </div>
          )}

          <div className="bk-play">
            <div
              ref={gridRef}
              className={clsx("bk-grid", dragging && "bk-grid-dragging", combo && "bk-grid-combo")}
              role="grid"
              aria-label="Blockudoku board"
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse" && !drag.current) setAim(null);
              }}
            >
              {(board ?? []).map((cell, index) => {
                const inGhost = ghost?.cells.has(index) ?? false;
                const clearOrder = clearing.indexOf(index);
                return (
                  <button
                    key={index}
                    type="button"
                    role="gridcell"
                    className={clsx(
                      "bk-cell",
                      isShadedBox(index) && "bk-cell-shade",
                      cell === 1 && "bk-cell-filled",
                      placedSet.has(index) && "bk-cell-pending",
                      inGhost && (ghost?.legal ? "bk-cell-ghost" : "bk-cell-ghost-bad"),
                      ghost?.legal && ghost.completes.has(index) && "bk-cell-will-clear",
                      clearOrder !== -1 && "bk-cell-clearing",
                      clearOrder !== -1 && clearingKinds[index] && `bk-cell-clearing-${clearingKinds[index]}`,
                    )}
                    style={clearOrder !== -1 ? ({ "--bk-clear-i": clearOrder } as React.CSSProperties) : undefined}
                    disabled={!active}
                    aria-label={`Row ${Math.floor(index / GRID_SIDE) + 1}, column ${(index % GRID_SIDE) + 1}, ${cell === 1 ? "filled" : "empty"}`}
                    onPointerEnter={(event) => hoverCell(index, event.pointerType)}
                    onClick={() => tapCell(index)}
                  />
                );
              })}
            </div>

            {!solo.settled && inventory && (
              <div
                className={clsx("bk-tray", view?.dealing && "bk-tray-dealing")}
                role="group"
                aria-label="Pieces"
                aria-busy={view?.dealing ?? false}
              >
                {inventory.map((piece, slot) => {
                  const stuck = piece !== null && board !== null && !canPlaceAnywhere(board, piece);
                  return (
                    <button
                      key={slot}
                      type="button"
                      className={clsx(
                        "bk-slot",
                        selected === slot && piece && "bk-slot-selected",
                        stuck && "bk-slot-stuck",
                      )}
                      disabled={!active || piece === null}
                      aria-pressed={selected === slot && piece !== null}
                      aria-label={piece ? `Piece ${slot + 1}${stuck ? ", fits nowhere" : ""}` : `Piece ${slot + 1}, played`}
                      onPointerDown={(event) => onTrayPointerDown(slot, event)}
                      onPointerMove={onTrayPointerMove}
                      onPointerUp={(event) => endDrag(event, true)}
                      onPointerCancel={(event) => endDrag(event, false)}
                      onClick={() => onTrayClick(slot)}
                    >
                      {piece && <PieceGlyph shape={piece} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {solo.settled ? (
            <SoloResult
              round={attempt}
              won="Target reached"
              lost={jammed ? "Board jammed" : "Gave up"}
              detail={
                <>
                  {attempt.board.score.toLocaleString()} of {attempt.targetScore.toLocaleString()} ·{" "}
                  {formatDuration(clockMs)} · {capitalized(attempt.difficulty)}
                </>
              }
              onPlayAgain={() => { solo.setAttempt(null); clearAim(); setGain(null); clearFlash(); }}
            />
          ) : (
            <>
              <p className="bk-hint">
                {selectedShape === null
                  ? view?.dealing
                    ? "Dealing the next pieces."
                    : "Tap a piece, or drag it onto the board."
                  : ghost === null
                    ? "Tap the board to aim the piece."
                    : ghost.legal
                      ? "Tap the shaded shape to drop it, or tap elsewhere to move it."
                      : "It does not fit there. Tap somewhere else."}
              </p>
              <GiveUp disabled={busy || placements.pending.length > 0} onClick={resign} />
            </>
          )}
        </div>
      )}
    </SoloShell>
  );
}
