"use client";

import { useLayoutEffect, useRef } from "react";

const EDGE = 8;

export function useKeepOnScreen<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    card.style.translate = "";
    const box = card.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    let dx = 0;
    let dy = 0;
    if (box.right > width - EDGE) {
      const flipped = -(box.width + 32);
      dx = box.left + flipped >= EDGE ? flipped : width - EDGE - box.right;
    }
    if (box.left + dx < EDGE) dx = EDGE - box.left;
    if (box.bottom > height - EDGE) dy = height - EDGE - box.bottom;
    if (box.top + dy < EDGE) dy = EDGE - box.top;
    if (dx !== 0 || dy !== 0) card.style.translate = `${dx}px ${dy}px`;
  });
  return ref;
}
