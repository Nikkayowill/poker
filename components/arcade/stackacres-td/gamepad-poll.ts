import { useSyncExternalStore } from "react";
import { notePadUse } from "@/lib/stackacres/haptics";
import { confirmsOnRight } from "./control-prefs";
import { PAD_AT_REST, padFamily, readPad, type PadFamily, type PadRead } from "@/lib/stackacres-td/gamepad-controls";

type Listener = (read: PadRead) => void;

const listeners = new Set<Listener>();
let frame = 0;
let before: readonly boolean[] = [];
let wired = false;

/**
 * The first controller in the browser's standard layout that is plugged in and awake. Browsers show none until one
 * of its buttons is pressed. A wheel, a flight stick or a pad the browser has no layout for is left alone: its
 * sticks and buttons are in other places, and one resting off centre would walk him for ever.
 */
function firstPad(): Gamepad | null {
  try {
    for (const pad of navigator.getGamepads?.() ?? []) if (pad?.connected && pad.mapping === "standard") return pad;
  } catch {
    // Not allowed here (an embedded page without the permission). There is no controller to read.
  }
  return null;
}

/** Nothing is being read any more: whatever was held is let go, and the screen goes back to mouse or touch. */
function rest(): void {
  if (before.length > 0) for (const listener of [...listeners]) listener(PAD_AT_REST);
  before = [];
  delete document.documentElement.dataset.saPad;
}

function tick(): void {
  frame = 0;
  const pad = firstPad();
  if (!pad || listeners.size === 0) {
    // Unplugged, or asleep. A stick that was pushed must not go on walking him.
    rest();
    return;
  }
  frame = requestAnimationFrame(tick);
  // A hidden tab is not being played, and a button held as it went must not fire when it comes back.
  if (document.hidden) return;
  const buttons = pad.buttons.map((button) => button.pressed);
  const read = readPad({ axes: pad.axes, buttons }, before, confirmsOnRight());
  before = buttons;
  if (read.active) {
    notePadUse(performance.now());
    // The stylesheet shows what each button does, and draws the menu cursor, while this is set.
    document.documentElement.dataset.saPad = padFamily(pad.id);
  }
  for (const listener of [...listeners]) listener(read);
}

/** A mouse, a finger or a key takes over from the controller. The key presses sent on its behalf are not that. */
function handBack(event: Event): void {
  if (event.isTrusted) delete document.documentElement.dataset.saPad;
}

function start(): void {
  if (frame === 0 && listeners.size > 0 && firstPad()) frame = requestAnimationFrame(tick);
}

/**
 * Calls `listener` every frame while a controller is connected and the page is showing, once more with the
 * controller at rest when it is unplugged, and not at all while there is none: a farm with no controller pays
 * nothing for this. Returns the call that stops it.
 */
export function watchPad(listener: Listener): () => void {
  listeners.add(listener);
  if (!wired) {
    wired = true;
    window.addEventListener("gamepadconnected", start);
    window.addEventListener("pointerdown", handBack, true);
    window.addEventListener("keydown", handBack, true);
  }
  start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      cancelAnimationFrame(frame);
      frame = 0;
      rest();
    }
  };
}

function onPlugged(changed: () => void): () => void {
  window.addEventListener("gamepadconnected", changed);
  window.addEventListener("gamepaddisconnected", changed);
  return () => {
    window.removeEventListener("gamepadconnected", changed);
    window.removeEventListener("gamepaddisconnected", changed);
  };
}
const familyNow = (): PadFamily => padFamily(firstPad()?.id ?? "");
const xboxOnServer = (): PadFamily => "xbox";

/** Whose buttons to name in Settings: the connected controller's, or an Xbox pad's while there is none. */
export function usePadFamily(): PadFamily {
  return useSyncExternalStore(onPlugged, familyNow, xboxOnServer);
}
