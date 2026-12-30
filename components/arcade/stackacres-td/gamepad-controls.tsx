"use client";

import { useEffect } from "react";
import type { Point } from "@/lib/stackacres-td/movement";
import { watchPad } from "./gamepad-poll";
import { inputBlocked } from "./input-blocked";
import { focusable, moveFocus } from "./focus-moves";

/** The keys round the map a controller presses for the player. */
const KEYS = { kit: ".sa-kit-key", map: ".htp-trigger", menu: ".sa-music-toggle" } as const;

const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
const same = (a: Point | null, b: Point | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y);

/**
 * What can be open over the map without being a screen of its own: the bar for placing, moving or rounding up, the
 * strip of path tiles, the kit's drawer with the bag or the seed wheel, and the hunting guide.
 */
const PANELS = '[role="toolbar"], .sa-placing, .sa-kit-stack, .sa-field-guide';

/** The open panel a controller's direction pad works, if there is one with anything to press. */
function openPanel(): HTMLElement | null {
  for (const panel of document.querySelectorAll<HTMLElement>(PANELS)) if (focusable(panel).length > 0) return panel;
  return null;
}

/** How fast the right stick slides the view when pushed all the way. */
const LOOK_CSS_PER_SECOND = 620;

/** A fight on the line listens for Space itself, and a hunt for C. The controller's buttons are those keys to them. */
function sendKey(type: "keydown" | "keyup", key: string, code: string): void {
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
}

/**
 * A controller on the farm. It drives the same calls the keyboard does, so everything those already guard (a cast
 * in the air, a screen coming up) is guarded here too. Menus are `use-gamepad-menus.ts`'s.
 */
export function StackAcresGamepad({ onStick, onUseHeld, onToolStep, onZoom, onLook, onCancel, onAbortUse, hidden, aiming }: {
  onStick: (point: Point | null) => void;
  onUseHeld: (held: boolean) => void;
  onToolStep: (way: -1 | 1) => void;
  onZoom: (steps: -1 | 1) => void;
  /** Slides the view by this many CSS pixels. Walking brings it back. */
  onLook: (dx: number, dy: number) => void;
  onCancel: () => void;
  onAbortUse?: () => void;
  /** Something else has the farmer: a cast in the air, a fish on the line. */
  hidden: boolean;
  /** A hunter is lining up a shot. The map key whistles then, as C does. */
  aiming: boolean;
}) {
  useEffect(() => {
    let stick: Point | null = null;
    let using = false;
    let spaceDown = false;
    let lookedAt = 0;
    let barPress = false;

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
        if (read.use !== spaceDown) sendKey(read.use ? "keydown" : "keyup", " ", "Space");
        spaceDown = read.use;
        if (read.pressed.includes("cancel")) onCancel();
        return;
      }
      spaceDown = false;
      // While a panel is open over the map, the stick still walks (and carries a piece being placed) and the
      // direction pad works the panel's buttons, which are otherwise out of a controller's reach.
      const bar = openPanel();
      const walk = bar && read.byPad ? null : read.stick;
      if (!same(stick, walk)) onStick(walk);
      stick = walk;
      // Walking off with the stick leaves the panel: A is the tool in his hand again.
      if (walk && bar?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      const onBar = bar !== null && bar.contains(document.activeElement);
      if (bar) {
        for (const button of read.pressed) {
          if (button === "up" || button === "down" || button === "left" || button === "right") moveFocus(bar, button);
        }
        if (onBar && read.pressed.includes("use")) {
          (document.activeElement as HTMLElement).click();
          barPress = true;
        }
      }
      // A press that went to the bar is not also a swing of the tool, for as long as A stays down.
      if (!read.use) barPress = false;
      const use = read.use && !barPress;
      if (using !== use) onUseHeld(use);
      using = use;
      const now = performance.now();
      // By the clock, so the view slides as fast on a slow phone as on a fast screen. A stall is not one long slide.
      if (read.look) {
        const seconds = Math.min(now - lookedAt, 50) / 1000;
        onLook(read.look.x * LOOK_CSS_PER_SECOND * seconds, read.look.y * LOOK_CSS_PER_SECOND * seconds);
      }
      lookedAt = now;
      for (const button of read.pressed) {
        if (button === "cancel") onCancel();
        else if (button === "toolPrev") onToolStep(-1);
        else if (button === "toolNext") onToolStep(1);
        else if (button === "zoomOut") onZoom(-1);
        else if (button === "zoomIn") onZoom(1);
        else if (button === "map" && aiming) sendKey("keydown", "c", "KeyC");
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
  }, [hidden, aiming, onStick, onUseHeld, onToolStep, onZoom, onLook, onCancel, onAbortUse]);

  return null;
}
