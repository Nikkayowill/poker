"use client";

import { useEffect } from "react";
import type { Point } from "@/lib/stackacres-td/movement";
import { watchPad } from "./gamepad-poll";
import { inputBlocked } from "./input-blocked";

/** The keys round the map a controller presses for the player. */
const KEYS = { kit: ".sa-kit-key", map: ".htp-trigger", menu: ".sa-music-toggle" } as const;

const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
const same = (a: Point | null, b: Point | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y);

/** A fight on the line and the like listen for Space themselves. The Use button is Space to them. */
function sendSpace(type: "keydown" | "keyup"): void {
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key: " ", code: "Space", bubbles: true, cancelable: true }));
}

/**
 * A controller on the farm. It drives the same calls the keyboard does, so everything those already guard (a cast
 * in the air, a screen coming up) is guarded here too. Menus are `use-gamepad-menus.ts`'s.
 */
export function StackAcresGamepad({ onStick, onUseHeld, onToolStep, onZoom, onCancel, onAbortUse, hidden }: {
  onStick: (point: Point | null) => void;
  onUseHeld: (held: boolean) => void;
  onToolStep: (way: -1 | 1) => void;
  onZoom: (steps: -1 | 1) => void;
  onCancel: () => void;
  onAbortUse?: () => void;
  /** Something else has the farmer: a cast in the air, a fish on the line. */
  hidden: boolean;
}) {
  useEffect(() => {
    let stick: Point | null = null;
    let using = false;
    let spaceDown = false;

    const letGo = () => {
      if (stick) onStick(null);
      stick = null;
      if (using) {
        // A cast that was charging is put down, not thrown, when a screen takes over.
        if (onAbortUse) onAbortUse();
        else onUseHeld(false);
      }
      using = false;
    };
    const stop = watchPad((read) => {
      if (inputBlocked()) {
        letGo();
        return;
      }
      if (hidden) {
        letGo();
        if (read.use !== spaceDown) sendSpace(read.use ? "keydown" : "keyup");
        spaceDown = read.use;
        if (read.pressed.includes("cancel")) onCancel();
        return;
      }
      spaceDown = false;
      if (!same(stick, read.stick)) onStick(read.stick);
      stick = read.stick;
      if (using !== read.use) onUseHeld(read.use);
      using = read.use;
      for (const button of read.pressed) {
        if (button === "cancel") onCancel();
        else if (button === "toolPrev") onToolStep(-1);
        else if (button === "toolNext") onToolStep(1);
        else if (button === "zoomOut") onZoom(-1);
        else if (button === "zoomIn") onZoom(1);
        else if (button === "kit" || button === "map" || button === "menu") {
          // The stick is let go first, as a thumb is when a screen comes up over it.
          letGo();
          press(KEYS[button]);
        }
      }
    });
    return () => {
      stop();
      letGo();
    };
  }, [hidden, onStick, onUseHeld, onToolStep, onZoom, onCancel, onAbortUse]);

  return null;
}
