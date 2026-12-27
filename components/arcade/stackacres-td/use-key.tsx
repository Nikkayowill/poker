"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import type { SmartIcon } from "@/lib/stackacres/smart-action";
import { StackAcresMuiIcon } from "../stackacres/stackacres-mui-icon";

export function StackAcresUseKey({
  onHeld,
  label,
  word,
  icon,
  glyph,
  idle,
  hidden,
}: {
  onHeld: (down: boolean) => void;
  label: string;
  word: string;
  icon: SmartIcon | null;
  /** A picture of its own, where no smart action's fits. */
  glyph?: React.ReactNode;
  idle: boolean;
  hidden?: boolean;
}) {
  const held = useRef(false);
  const [down, setDown] = useState(false);
  const onHeldRef = useRef(onHeld);
  useEffect(() => {
    onHeldRef.current = onHeld;
  });

  const release = () => {
    if (!held.current) return;
    held.current = false;
    setDown(false);
    onHeldRef.current(false);
  };

  // An app switch never sends the pointerup, so a held key would stroke forever.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") release();
    };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", onHidden);
      if (held.current) onHeldRef.current(false);
    };
  }, []);

  useEffect(() => {
    if (hidden) release();
  }, [hidden]);

  const press = (event: { currentTarget: HTMLElement; pointerId: number; preventDefault: () => void }) => {
    if (held.current) return;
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
      className={clsx("sa-use-key", { "is-away": hidden || (idle && !down), "is-held": down })}
      data-smart={word || undefined}
      aria-label={label}
      title={label}
      onPointerDown={press}
      onPointerUp={lift}
      onPointerCancel={lift}
      onLostPointerCapture={lift}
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
      onBlur={release}
    >
      {icon && <StackAcresMuiIcon name={icon} />}
      {glyph}
      {word && <span className="sa-use-word">{word}</span>}
    </button>
  );
}
