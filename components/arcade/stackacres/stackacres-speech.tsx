"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  REST,
  charsShown,
  gestureFrame,
  gestureMs,
  speakerSheet,
  talkFrame,
  typedAt,
  typingMs,
  voiceCents,
  type Gesture,
  type SpeakerId,
} from "@/lib/stackacres/speech";
import { dialogAudio, type SpokenLine } from "@/lib/audio/dialog-audio";

interface StackAcresSpeechProps {
  who?: SpeakerId;
  name: string;
  line: string;
  gesture?: { kind: Gesture; nonce: number } | null;
  bare?: boolean;
  className?: string;
}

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
  return <SpeechBody key={`${props.name}:${props.line}`} {...props} />;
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

  const voice = useRef<SpokenLine | null>(null);
  useEffect(() => {
    // A line that arrives all at once, skipped or with motion off, is not being spoken.
    if (reduced || skipped) return;
    voice.current = dialogAudio.startLine(line, typedAt(line), voiceCents(who));
    return () => { voice.current = null; };
  }, [line, who, reduced, skipped]);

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
      voice.current?.advance(elapsed);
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
    <div
      className={["sa-speech", bare ? "is-bare" : "", className ?? ""].filter(Boolean).join(" ")}
      data-typing={shown < line.length || undefined}
      data-tap={shown < line.length ? "tap" : undefined}
      onClick={shown < line.length ? () => setSkipped(true) : undefined}
    >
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
      <span className="sa-speech-name">{name}</span>
      <p className="sa-speech-line">
        <span className="sr-only">{line}</span>
        <span aria-hidden="true">
          {line.slice(0, shown)}
          <span className="sa-speech-unsaid">{line.slice(shown)}</span>
        </span>
      </p>
    </div>
  );
}
