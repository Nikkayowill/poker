"use client";

import { useEffect, useRef, type RefObject } from "react";
import { frameLimitFor, measureRefreshInterval } from "@/lib/stackdead/frame-cap";
import { loadHudFont } from "./hud-style";
import type { Insets, NetPlay, StackDeadScene } from "./stackdead-scene";

const MAX_PIXEL_RATIO = 2;
/** 1.5x is about 40% fewer pixels than 2x, which is most of the battery a frame costs on a phone. */
const PHONE_PIXEL_RATIO = 1.5;

function pixelRatio(): number {
  const phone = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  return Math.min(phone ? PHONE_PIXEL_RATIO : MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
}

interface PhaserMount {
  /** Null until the screen has been asked; nothing is mounted before then. */
  touch: boolean | null;
  begun: boolean;
  hostRef: RefObject<HTMLDivElement | null>;
  /** Its padding is the device's safe-area insets. */
  probeRef: RefObject<HTMLDivElement | null>;
  sceneRef: RefObject<StackDeadScene | null>;
  heldUpright: RefObject<boolean>;
  mutedRef: RefObject<boolean>;
  netRef: RefObject<NetPlay | null>;
  onReady: () => void;
  onRunEnd: () => void;
  onFail: () => void;
}

/** Loads Phaser and the scene once a run begins, keeps the canvas fitted to its box, and tears both down after. */
export function useStackDeadPhaser({ touch, begun, hostRef, probeRef, sceneRef, heldUpright, mutedRef, netRef, onReady, onRunEnd, onFail }: PhaserMount): void {
  const latest = useRef({ onReady, onRunEnd, onFail });
  useEffect(() => {
    latest.current = { onReady, onRunEnd, onFail };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (touch === null || !begun || !host) return;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;

    const readInsets = (): Insets => {
      const probe = probeRef.current;
      if (!probe) return { top: 0, right: 0, bottom: 0, left: 0 };
      const style = getComputedStyle(probe);
      return {
        top: parseFloat(style.paddingTop) || 0,
        right: parseFloat(style.paddingRight) || 0,
        bottom: parseFloat(style.paddingBottom) || 0,
        left: parseFloat(style.paddingLeft) || 0,
      };
    };

    void (async () => {
      const [Phaser, { StackDeadScene: SceneClass }, refresh] = await Promise.all([
        import("phaser"),
        import("./stackdead-scene"),
        measureRefreshInterval(),
        loadHudFont(),
      ] as const);
      if (cancelled) return;

      const scene = new SceneClass({ touch, pixelRatio, insets: readInsets, onReady: () => latest.current.onReady(), net: netRef.current ?? undefined, onRunEnd: () => latest.current.onRunEnd() });
      sceneRef.current = scene;
      scene.setPaused(heldUpright.current);
      scene.setMuted(mutedRef.current);

      const size = () => {
        const ratio = pixelRatio();
        return {
          width: Math.max(16, Math.floor(host.clientWidth * ratio)),
          height: Math.max(16, Math.floor(host.clientHeight * ratio)),
        };
      };
      const first = size();
      const instance = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host,
        backgroundColor: "#000000",
        scale: { mode: Phaser.Scale.NONE, width: first.width, height: first.height },
        // Draw 50 to 90 frames a second, not every refresh of a 144 Hz screen.
        fps: { limit: refresh === null ? 0 : frameLimitFor(refresh) },
        scene,
      });
      game = instance;

      const fit = () => {
        const canvas = instance.canvas;
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        canvas.style.display = "block";
        instance.scale.updateBounds();
      };
      fit();
      instance.scale.on("resize", fit);

      observer = new ResizeObserver(() => {
        const next = size();
        instance.scale.resize(next.width, next.height);
        fit();
      });
      observer.observe(host);
    })().catch((error: unknown) => {
      console.error("StackDead failed to load", error);
      if (!cancelled) latest.current.onFail();
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      game?.destroy(true);
      game = null;
      sceneRef.current = null;
    };
    // The refs are stable and the callbacks are read through `latest`, so only a new run remounts the game.
  }, [touch, begun, hostRef, probeRef, sceneRef, heldUpright, mutedRef, netRef]);
}
