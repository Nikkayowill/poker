"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Shuffle } from "lucide-react";
import { DailyPuzzle, dailyShareLink, useDailyPuzzle } from "@/components/arcade/daily-puzzle";
import { CONNECTIONS_PRESSURE_RULES } from "@/lib/arcade/ante-up-connections";
import { alignSelectionInline, selectionKey, shuffleBoardOrder } from "@/lib/arcade/puzzles/board-order";
import { CONNECTIONS_GROUP_SIZE, type ConnectionsSnapshot } from "@/lib/arcade/puzzles/connections";
import { connectionsShareText } from "@/lib/arcade/puzzles/share";
import { clearSound, comboSound, selectSound, tapSound } from "@/lib/audio/ui-sounds";

const solvedCount = (round: ConnectionsSnapshot | null) => round?.revealed.filter((group) => group.solved).length ?? 0;

const LEVEL_CLASS = ["cx-level-0", "cx-level-1", "cx-level-2", "cx-level-3"];

export function ConnectionsBoard({ day, onExit }: { day?: string; onExit?: () => void } = {}) {
  const daily = useDailyPuzzle<ConnectionsSnapshot & { wager: number; payout: number }>("connections", day);
  const { round, finished, playable } = daily;
  const [selection, setSelection] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [alignedKey, setAlignedKey] = useState<string | null>(null);

  // The player's own order, less words already solved. Anything new goes on the end.
  const displayed = useMemo(() => {
    if (!round) return [];
    const live = new Set(round.words);
    const kept = order.filter((word) => live.has(word));
    const added = round.words.filter((word) => !kept.includes(word));
    return [...kept, ...added];
  }, [order, round]);

  const picked = useMemo(
    () => selection.filter((word) => displayed.includes(word)),
    [displayed, selection],
  );

  const toggle = (word: string) => {
    if (!playable) return;
    setSelection((current) =>
      current.includes(word)
        ? current.filter((entry) => entry !== word)
        : current.length >= CONNECTIONS_GROUP_SIZE
          ? current
          : [...current, word],
    );
  };

  const submit = () => {
    if (!round || !playable || picked.length !== CONNECTIONS_GROUP_SIZE) return;
    const guess = [...picked];
    const solvedBefore = solvedCount(round);
    void daily.act({ selection: guess }).then(({ ok, rolledOver, round: next }) => {
      if (rolledOver || (ok && next)) setSelection([]);
      if (!ok || !next) return;
      const solvedAfter = solvedCount(next);
      if (solvedAfter > solvedBefore) {
        if (solvedAfter >= next.revealed.length) comboSound(); else clearSound();
      }
      if (next.status === "active" && next.lastVerdict === "one-away") daily.flash("One away…");
    });
  };

  const shuffle = () => {
    const random = (max: number) => Math.floor(Math.random() * max);
    const key = selectionKey(picked);
    const aligning = picked.length > 0 && key !== alignedKey;
    setOrder(aligning ? alignSelectionInline(displayed, picked, random) : shuffleBoardOrder(displayed, random));
    setAlignedKey(picked.length > 0 ? key : null);
  };

  const mistakesLeft = round ? round.mistakesAllowed - round.mistakes : 0;

  return (
    <DailyPuzzle
      daily={daily}
      onExit={onExit}
      title="Connections"
      tagline="Find the four groups of four"
      progress={`${solvedCount(round)}/4 groups`}
      leaveMessage="Your wager is still in play on today's puzzle. Leaving won't give it up — come back and finish it."
      helpTitle="Connections"
      help={
        <>
          <p>
            Find the four hidden groups of four among sixteen words. Select four tiles and
            submit a guess; a wrong one costs a mistake and, if three of your four share a
            group, tells you &ldquo;one away&rdquo; without saying which. Find all four groups
            before you run out of mistakes and you win.
          </p>
          <p>
            It&apos;s one shared puzzle a day for everyone, so there&apos;s exactly one wagered
            attempt allowed — choose your wager, or play free, before it opens. A clean solve
            with no mistakes pays the most, and running out of mistakes loses the wager
            outright. Whatever you wager, the payout it can earn is locked in the moment the
            round opens.
          </p>
          <p>
            Bigger wagers leave less room for trial and error: from 10,000 Gold three mistakes end
            the board, from 100,000 Gold two do, and from 1,000,000 Gold one does. At those
            stakes only a clean solve makes a profit.
          </p>
        </>
      }
      noun="puzzle"
      staked="A clean solve pays out the most, and running out of mistakes loses the wager outright."
      rules={CONNECTIONS_PRESSURE_RULES}
      verdict={
        round?.status !== "won"
          ? "Out of mistakes. The groups are above."
          : round.mistakes === 0
            ? "Perfect — all four, no mistakes."
            : `Solved with ${round.mistakes} mistake${round.mistakes === 1 ? "" : "s"}.`
      }
      shareText={round && connectionsShareText(round, dailyShareLink("connections"))}
    >
      {round && (
        <section className="cx-board" aria-busy={daily.busy}>
          {round.revealed.map((group) => (
            <div
              key={group.level}
              className={clsx("cx-group", LEVEL_CLASS[group.level], !group.solved && "cx-group-missed")}
            >
              <strong>{group.label}</strong>
              <span>{group.members.join(", ")}</span>
            </div>
          ))}

          <div className={clsx("cx-tiles", daily.notice && "cx-tiles-shake")}>
            {displayed.map((word) => (
              <button
                key={word}
                type="button"
                className={clsx("cx-tile", picked.includes(word) && "cx-tile-on")}
                onClick={() => { tapSound(); toggle(word); }}
                disabled={!playable}
                aria-pressed={picked.includes(word)}
              >
                {word}
              </button>
            ))}
          </div>
        </section>
      )}

      {!finished && round && (
        <>
          <p className="cx-mistakes" aria-label={`${mistakesLeft} mistakes remaining`}>
            Mistakes remaining:
            <span className="cx-pips">
              {Array.from({ length: round.mistakesAllowed }, (_, index) => (
                <i key={index} className={clsx("cx-pip", index >= mistakesLeft && "cx-pip-spent")} />
              ))}
            </span>
          </p>

          <section className="cx-controls">
            <button type="button" className="cx-action" onClick={() => { selectSound(); shuffle(); }} disabled={!playable}>
              <Shuffle size={14} aria-hidden="true" /> Shuffle
            </button>
            <button
              type="button"
              className="cx-action"
              onClick={() => { tapSound(); setSelection([]); }}
              disabled={!playable || picked.length === 0}
            >
              Deselect all
            </button>
            <button
              type="button"
              className="cx-action cx-action-submit"
              onClick={() => { selectSound(); submit(); }}
              disabled={!playable || picked.length !== CONNECTIONS_GROUP_SIZE}
            >
              Submit
            </button>
          </section>
        </>
      )}
    </DailyPuzzle>
  );
}
