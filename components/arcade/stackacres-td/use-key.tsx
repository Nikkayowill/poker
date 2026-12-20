"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import type { SmartIcon } from "@/lib/stackacres/smart-action";
import { StackAcresMuiIcon } from "../stackacres/stackacres-mui-icon";

/**
 * The Smart Action button, bottom right across from the thumb stick: do the most useful thing
 * on the square he faces (lib/stackacres/smart-action.ts), drawn as that job's picture and one word.
 * When there is nothing to do it fades out instead of sitting there lit and doing nothing.
 *
 * Press it and the one square he is standing on is worked. HOLD it and walk,
 * and every bed he steps onto is worked as he reaches it, which is how a row
 * gets watered or hoed in one stroke -- the scene decides which bed and when
 * (scene.ts's `useSquare`), this only says whether the key is down.
 *
 * Same shape as the stick: a fixed key rather than one that appears under the
 * thumb, and a hold that survives the page being left mid-press.
 */

export function StackAcresUseKey({
  onHeld,
  label,
  word,
  icon,
  idle,
  hidden,
}: {
  onHeld: (down: boolean) => void;
  /** What the belt is holding, so the key announces the job rather than "Use". */
  label: string;
  /** One word for the job, drawn under the picture. */
  word: string;
  icon: SmartIcon | null;
  /** Nothing to do on the square in front. Fades the key away, but never takes it from a thumb already holding it. */
  idle: boolean;
  /** Stood down while the world has the farmer (a cast). Faded, not unmounted,
   *  for the same reason the stick is. */
  hidden?: boolean;
}) {
  const held = useRef(false);
  /** Repaints the held look; `held` is the ref the handlers read. */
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
    // `release` only reads refs and a stable setter.
  }, []);

  // Standing down mid-press lets go, so the stroke doesn't survive the cast
  // that hid the key.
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
      // A keyboard reaches the same thing: hold to stroke, let go to stop.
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
      {word && <span className="sa-use-word">{word}</span>}
    </button>
  );
}
