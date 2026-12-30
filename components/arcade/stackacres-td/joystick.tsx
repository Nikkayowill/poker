"use client";

import { useEffect, useRef } from "react";
import { stickVector, type Point } from "@/lib/stackacres-td/movement";
import { watchForCover } from "./input-blocked";
import { stickFloats } from "./use-stick-side";

const REACH = 32;
/** How far from its resting place the stick's middle will come to meet a thumb. The stylesheet's catch area matches. */
const FLOAT_REACH = 56;
/** How far the stick is drawn from where it rests right now, mid-glide or not. */
function glideLeft(stick: Element): { x: number; y: number } {
  const [x = 0, y = 0] = getComputedStyle(stick).translate.split(" ").map((part) => Number.parseFloat(part));
  return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
}
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

export function StackAcresJoystick({
  onStick,
  hidden,
}: {
  onStick: (push: Point | null) => void;
  hidden?: boolean;
}) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const held = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const frame = useRef(0);
  const unwatch = useRef<(() => void) | null>(null);
  const onStickRef = useRef(onStick);
  useEffect(() => {
    onStickRef.current = onStick;
  });

  const placeKnob = (x: number, y: number) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      baseRef.current?.style.setProperty("--kx", `${x}px`);
      baseRef.current?.style.setProperty("--ky", `${y}px`);
    });
  };

  const follow = (clientX: number, clientY: number) => {
    const grip = held.current;
    if (!grip) return;
    const dx = clientX - grip.cx;
    const dy = clientY - grip.cy;
    const reach = Math.hypot(dx, dy);
    const clamp = reach > REACH ? REACH / reach : 1;
    placeKnob(dx * clamp, dy * clamp);
    onStickRef.current(stickVector(dx, dy, REACH));
  };

  /** Slides the whole stick off its resting place, for a centre that follows the thumb. */
  const moveBase = (x: number, y: number) => {
    baseRef.current?.style.setProperty("--bx", `${x}px`);
    baseRef.current?.style.setProperty("--by", `${y}px`);
  };

  const release = () => {
    if (!held.current) return;
    held.current = null;
    moveBase(0, 0);
    unwatch.current?.();
    unwatch.current = null;
    baseRef.current?.classList.remove("is-held");
    placeKnob(0, 0);
    onStickRef.current(null);
  };

  // Let go if the page is left mid-push (an app switch never sends the pointerup), and on unmount.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") release();
    };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", onHidden);
      cancelAnimationFrame(frame.current);
      unwatch.current?.();
      if (held.current) onStickRef.current(null);
    };
    // `release` only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hidden for a cast or a shot: whatever was holding it lets go.
  useEffect(() => {
    if (hidden) release();
    // `release` only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden]);

  return (
    <div
      ref={baseRef}
      className={hidden ? "sa-joystick is-away" : "sa-joystick"}
      aria-hidden="true"
      onPointerDown={(event) => {
        if (held.current) return;
        event.preventDefault();
        const box = event.currentTarget.getBoundingClientRect();
        // Where the stick rests. It may be caught part way through its glide home from the last push, so what
        // is left of that glide is read off the page and taken away.
        const glide = glideLeft(event.currentTarget);
        const rest = { x: box.left + box.width / 2 - glide.x, y: box.top + box.height / 2 - glide.y };
        // Following the thumb: the stick's middle comes to where the thumb landed, so no push is read until the
        // thumb moves. It goes only as far as its catch area reaches, and never off the screen.
        const to = stickFloats()
          ? {
              x: clamp(event.clientX, Math.max(box.width / 2, rest.x - FLOAT_REACH), Math.min(window.innerWidth - box.width / 2, rest.x + FLOAT_REACH)),
              y: clamp(event.clientY, Math.max(box.height / 2, rest.y - FLOAT_REACH), Math.min(window.innerHeight - box.height / 2, rest.y + FLOAT_REACH)),
            }
          : rest;
        moveBase(to.x - rest.x, to.y - rest.y);
        held.current = { id: event.pointerId, cx: to.x, cy: to.y };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.classList.add("is-held");
        unwatch.current = watchForCover(release);
        follow(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (held.current?.id === event.pointerId) follow(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => {
        if (held.current?.id === event.pointerId) release();
      }}
      onPointerCancel={(event) => {
        if (held.current?.id === event.pointerId) release();
      }}
      onLostPointerCapture={(event) => {
        if (held.current?.id === event.pointerId) release();
      }}
    >
      <span className="sa-joystick-knob" />
    </div>
  );
}
