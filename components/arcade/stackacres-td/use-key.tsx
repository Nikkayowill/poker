"use client";

import clsx from "clsx";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SmartIcon } from "@/lib/stackacres/smart-action";
import { StackAcresMuiIcon } from "../stackacres/stackacres-mui-icon";

export function StackAcresUseKey({
  onHeld,
  onAbort,
  label,
  word,
  icon,
  glyph,
  idle,
  hidden,
  waiting,
}: {
  onHeld: (down: boolean) => void;
  onAbort?: () => void;
  label: string;
  word: string;
  icon: SmartIcon | null;
  /** A picture of its own, where no smart action's fits. */
  glyph?: React.ReactNode;
  idle: boolean;
  hidden?: boolean;
  /** There, but with nothing to do yet. */
  waiting?: boolean;
}) {
  const held = useRef(false);
  const [down, setDown] = useState(false);
  const onHeldRef = useRef(onHeld);
  const abortRef = useRef(onAbort);
  useEffect(() => {
    onHeldRef.current = onHeld;
    abortRef.current = onAbort;
  });

  const release = useCallback((cancelled = false) => {
    if (!held.current) return;
    held.current = false;
    setDown(false);
    if (cancelled && abortRef.current) abortRef.current();
    else onHeldRef.current(false);
  }, []);

  const abort = useCallback(() => release(true), [release]);

  // An app switch never sends the pointerup, so a held key would stroke forever.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") abort();
    };
    window.addEventListener("blur", abort);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("blur", abort);
      document.removeEventListener("visibilitychange", onHidden);
      abort();
    };
  }, [abort]);

  useEffect(() => {
    if (hidden) abort();
  }, [hidden, abort]);

  const press = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (held.current || (onAbort && (!event.isPrimary || event.button !== 0))) return;
    event.preventDefault();
    held.current = true;
    setDown(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    onHeldRef.current(true);
  };

  const lift = () => release();

  return (
    <button
      type="button"
      className={clsx("sa-use-key", { "is-away": hidden || (idle && !down), "is-held": down, "is-waiting": waiting && !down })}
      data-smart={word || undefined}
      aria-label={label}
      title={label}
      onPointerDown={press}
      onPointerUp={lift}
      onPointerCancel={abort}
      onLostPointerCapture={abort}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (held.current) return;
        held.current = true;
        setDown(true);
        onHeldRef.current(true);
      }}
      onKeyUp={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        release();
      }}
      onBlur={abort}
    >
      {icon && <StackAcresMuiIcon name={icon} />}
      {glyph}
      {word && <span className="sa-use-word">{word}</span>}
    </button>
  );
}
