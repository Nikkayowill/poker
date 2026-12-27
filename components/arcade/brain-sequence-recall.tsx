"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { tapSound } from "@/lib/audio/ui-sounds";
import { SEQUENCE_RECALL_BANDS, SEQUENCE_RECALL_LEGACY_BAND } from "@/lib/arcade/brain-streak";
import { BrainStreak, useAnswerKeys, useBrainStreakRound } from "./brain-streak";

const PAD_TONES = ["pad-red", "pad-blue", "pad-green", "pad-yellow", "pad-purple", "pad-orange"] as const;
const TAP_FLASH_MS = 180;

function Prompt() {
  const { prompt } = useBrainStreakRound();
  const length = (prompt.sequence as number[]).length;
  return <p className="brain-hint">{length} flashes</p>;
}

function Pads({
  colors,
  sequence,
  flashMs,
  gapMs,
  submit,
  busy,
  disabled,
}: {
  colors: number;
  sequence: number[];
  flashMs: number;
  gapMs: number;
  submit: (given: string) => void;
  busy: boolean;
  disabled: boolean;
}) {
  const [phase, setPhase] = useState<"watching" | "answering">("watching");
  const [flashing, setFlashing] = useState<number | null>(null);
  const [tapped, setTapped] = useState(0);
  const givenRef = useRef<number[]>([]);
  const tapFlash = useRef<number | null>(null);
  useEffect(() => () => {
    if (tapFlash.current !== null) window.clearTimeout(tapFlash.current);
  }, []);

  useEffect(() => {
    const step = flashMs + gapMs;
    const timers = sequence.flatMap((pad, i) => [
      window.setTimeout(() => setFlashing(pad), i * step),
      window.setTimeout(() => setFlashing(null), i * step + flashMs),
    ]);
    timers.push(window.setTimeout(() => setPhase("answering"), sequence.length * step));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
    // Plays once per mount: `key` remounts for a new sequence, and a re-sent copy of this one must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tap = (pad: number) => {
    if (phase !== "answering" || busy || disabled) return;
    tapSound();
    setFlashing(pad);
    if (tapFlash.current !== null) window.clearTimeout(tapFlash.current);
    tapFlash.current = window.setTimeout(() => setFlashing(null), TAP_FLASH_MS);
    givenRef.current = [...givenRef.current, pad];
    setTapped(givenRef.current.length);
    if (givenRef.current.length === sequence.length) {
      submit(givenRef.current.join(","));
      givenRef.current = [];
    }
  };

  useAnswerKeys((key) => {
    const pad = Number(key) - 1;
    if (!Number.isInteger(pad) || pad < 0 || pad >= colors) return false;
    tap(pad);
    return true;
  });

  return (
    <div className="brain-sequence">
      <p className={clsx("brain-turn", phase === "answering" && "brain-turn-yours")} aria-live="polite">
        {phase === "watching" ? "Watch…" : busy ? "Checking…" : "Your turn"}
      </p>
      <div className={clsx("brain-pads", colors > 4 && "brain-pads-wide")} aria-label={phase === "watching" ? "Watch the pattern" : "Repeat the pattern"}>
        {Array.from({ length: colors }, (_, pad) => (
          <button
            key={pad}
            type="button"
            className={clsx("brain-pad", PAD_TONES[pad], flashing === pad && "brain-pad-lit")}
            disabled={phase !== "answering" || disabled}
            onClick={() => tap(pad)}
            aria-label={`Pad ${pad + 1}`}
          >
            <kbd aria-hidden="true">{pad + 1}</kbd>
          </button>
        ))}
      </div>
      <ol className="brain-sequence-dots" aria-label={`${tapped} of ${sequence.length} entered`}>
        {sequence.map((_, i) => (
          <li key={i} className={clsx(i < tapped && "brain-dot-done")} />
        ))}
      </ol>
    </div>
  );
}

function Controls() {
  const { prompt, submit, busy, disabled } = useBrainStreakRound();
  const sequence = prompt.sequence as number[];
  const band = SEQUENCE_RECALL_LEGACY_BAND;
  return (
    <Pads
      key={sequence.join(",")}
      colors={prompt.colors as number}
      sequence={sequence}
      flashMs={typeof prompt.flashMs === "number" ? prompt.flashMs : band.flashMs}
      gapMs={typeof prompt.gapMs === "number" ? prompt.gapMs : band.gapMs}
      submit={submit}
      busy={busy}
      disabled={disabled}
    />
  );
}

function pressureLine(pressure: 1 | 2 | 3): string {
  const band = SEQUENCE_RECALL_BANDS[pressure];
  return `${band.pads} pads, ${band.flashMs}ms flashes, and sequences start at ${band.startLength}.`;
}

const PRESSURE_RULES = { 1: [pressureLine(1)], 2: [pressureLine(2)], 3: [pressureLine(3)] };

export function BrainSequenceRecall() {
  return (
    <BrainStreak
      gameId="sequence-recall"
      title="Sequence Recall"
      heading="Sequence Recall, against yourself"
      lobbyBlurb="Watch a growing flash pattern, then repeat it back exactly. One slip ends the run — the longer your streak, the more it pays."
      help={
        <>
          <p>
            Watch the pads flash in order, then tap them back in the same order. Every round the
            pattern grows by one. Get it right and the next round is one step longer; get it wrong
            and the run ends there.
          </p>
          <p>
            Wager Gold or play free, any time. Your streak decides the payout: a short run forfeits
            the wager, a long one multiplies it.
          </p>
        </>
      }
      scoreNoun="in a row"
      prompt={<Prompt />}
      controls={<Controls />}
      pressureRules={PRESSURE_RULES}
    />
  );
}
