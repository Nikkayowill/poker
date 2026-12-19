"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  REST,
  charsShown,
  gestureFrame,
  gestureMs,
  speakerSheet,
  talkFrame,
  typingMs,
  type Gesture,
  type SpeakerId,
} from "@/lib/stackacres/speech";

/**
 * The one speech box every StackAcres character talks in: a wooden window (LimeZu's Modern UI), the speaker's
 * portrait in its own frame on the left, their name on a tab, and the line. The line types out while the portrait
 * talks, then the face rests. A `gesture` with a new nonce plays a nod or a head shake once.
 *
 * Players who ask for reduced motion get the whole line at once and a still face. Screen readers always get the
 * whole line. Tapping the line finishes typing it.
 */
export interface StackAcresSpeechProps {
  /** Whose portrait to show. Townsfolk without one get the name and the line alone. */
  who?: SpeakerId;
  name: string;
  line: string;
  gesture?: { kind: Gesture; nonce: number } | null;
  /** Inside a card that already wears the wooden frame: no frame of its own. */
  bare?: boolean;
  className?: string;
}

/** Frames are 64 x 64. The CSS sets --sa-px, the size of one art pixel on screen, so the sheet scales with the frame. */
const FRAME = 64;
const art = (n: number) => `calc(var(--sa-px) * ${n})`;
const SHEET_SIZE = `${art(FRAME * 10)} ${art(FRAME * 3)}`;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

export function StackAcresSpeech(props: StackAcresSpeechProps) {
  // A new line starts the typing over.
  return <SpeechBody key={props.line} {...props} />;
}

interface Clock {
  elapsed: number;
  gesture: { kind: Gesture; elapsed: number } | null;
}

function SpeechBody({ who, name, line, gesture, bare, className }: StackAcresSpeechProps) {
  const reduced = useReducedMotion();
  const [skipped, setSkipped] = useState(false);
  const [clock, setClock] = useState<Clock>({ elapsed: 0, gesture: null });
  const lineStart = useRef<number | null>(null);
  const gestureStart = useRef<{ kind: Gesture; nonce: number; at: number | null } | null>(null);

  const gestureKind = gesture?.kind ?? null;
  const gestureNonce = gesture?.nonce ?? null;

  useEffect(() => {
    if (reduced) return;
    if (gestureKind !== null && gestureNonce !== null && gestureNonce !== gestureStart.current?.nonce) {
      gestureStart.current = { kind: gestureKind, nonce: gestureNonce, at: null };
    }
    let raf = 0;
    const tick = (now: number) => {
      lineStart.current ??= now;
      const elapsed = now - lineStart.current;
      const g = gestureStart.current;
      if (g && g.at === null) g.at = now;
      const gElapsed = g && g.at !== null ? now - g.at : null;
      const gestureOn = g !== null && gElapsed !== null && gElapsed < gestureMs(g.kind);
      setClock({ elapsed, gesture: gestureOn ? { kind: g.kind, elapsed: gElapsed } : null });
      const typing = !skipped && elapsed < typingMs(line);
      if (typing || gestureOn) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [line, reduced, skipped, gestureKind, gestureNonce]);

  const elapsed = reduced || skipped ? Number.POSITIVE_INFINITY : clock.elapsed;
  const shown = charsShown(line, elapsed);
  const frame = reduced
    ? REST
    : (clock.gesture && gestureFrame(clock.gesture.kind, clock.gesture.elapsed)) ?? talkFrame(line, elapsed);

  return (
    <div className={["sa-speech", bare ? "is-bare" : "", className ?? ""].filter(Boolean).join(" ")}>
      <span className="sa-speech-name">{name}</span>
      {who && (
        <div className="sa-speech-face" aria-hidden="true">
          <div
            className="sa-speech-portrait"
            style={{
              backgroundImage: `url(${speakerSheet(who)})`,
              backgroundSize: SHEET_SIZE,
              backgroundPosition: `${art(-frame.col * FRAME)} ${art(-frame.row * FRAME)}`,
            }}
          />
        </div>
      )}
      <p className="sa-speech-line" onClick={() => setSkipped(true)}>
        <span className="sr-only">{line}</span>
        <span aria-hidden="true">
          {line.slice(0, shown)}
          <span className="sa-speech-unsaid">{line.slice(shown)}</span>
        </span>
      </p>
    </div>
  );
}
