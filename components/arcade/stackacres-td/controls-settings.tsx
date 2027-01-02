"use client";

import { useEffect, useRef, useState } from "react";
import { saveBuzz, saveKeySize, savePadConfirm, saveStickSide, saveStickStyle, useBuzz, useKeySize, usePadConfirm, useStickSide, useStickStyle } from "./control-prefs";
import { PAD_NAMES, TOUCH_HELP, padHelp } from "@/lib/stackacres-td/gamepad-controls";
import { usePadFamily } from "./gamepad-poll";
import { assignKey, BINDINGS_CHANGED, BINDINGS_STORAGE_KEY, CONTROL_LABELS, DEFAULT_BINDINGS, isBindableKey, keyLabel, readBindings, type ControlAction } from "@/lib/stackacres-td/keyboard-controls";

export function StackAcresKeyboardSettings() {
  const [bindings, setBindings] = useState(DEFAULT_BINDINGS);
  const [editing, setEditing] = useState<ControlAction | null>(null);
  const [message, setMessage] = useState("");
  const captured = useRef("");
  useEffect(() => {
    const refresh = () => setBindings(readBindings());
    refresh();
    window.addEventListener(BINDINGS_CHANGED, refresh);
    return () => window.removeEventListener(BINDINGS_CHANGED, refresh);
  }, []);
  const save = (next: typeof bindings, note = "Controls saved on this browser.") => {
    try {
      localStorage.setItem(BINDINGS_STORAGE_KEY, JSON.stringify(next));
      setBindings(next);
      setEditing(null);
      setMessage(note);
      window.dispatchEvent(new Event(BINDINGS_CHANGED));
    } catch { setMessage("This browser could not save your controls."); }
  };
  return (
    <>
      {/* First, where there is a screen to touch: that is how most of those players play. Outside the keyboard's
          section, which the stylesheet takes away on a phone. */}
      <TouchHelp />
      <section className="sa-keyboard-settings sa-desktop-control" aria-label="Keyboard controls">
      <h3>Keyboard controls</h3>
      <p>Choose a control, then press any key. Escape cancels. Arrows also move, Space also uses, and the number pad also picks tools, unless you give those keys another job. Left click uses, right click cancels, and the wheel zooms like + and -. 0 puts the view back.</p>
      {(Object.keys(CONTROL_LABELS) as ControlAction[]).map((action) => (
        <button key={action} type="button" className="sa-settings-row" aria-label={`${CONTROL_LABELS[action]}: ${editing === action ? "Press a key…" : keyLabel(bindings[action])}`} onClick={() => { setEditing(action); setMessage(""); }} onBlur={() => setEditing(null)}
          onKeyDown={(event) => {
            // A controller's A is sent as Space. That is a press of this row, never the key the player is choosing.
            if (editing !== action || !event.isTrusted) return;
            event.preventDefault();
            event.stopPropagation();
            if (event.key === "Escape") { setEditing(null); setMessage(""); return; }
            if (event.repeat) return;
            if (!isBindableKey(event.code)) { setMessage("That key belongs to your system. Choose another."); return; }
            captured.current = event.code;
            const next = assignKey(bindings, action, event.code);
            if (next.conflict) {
              setMessage(CONTROL_LABELS[next.conflict] + " needs a key. Choose another key or rebind that control first.");
              return;
            }
            save(next.bindings, next.swapped ? `${keyLabel(event.code)} moved here. ${CONTROL_LABELS[next.swapped]} is now ${keyLabel(next.bindings[next.swapped])}.` : undefined);
          }}
          onKeyUp={(event) => {
            if (captured.current !== event.code) return;
            captured.current = "";
            event.preventDefault();
          }}>
          <span className="sa-settings-row-label">{CONTROL_LABELS[action]}</span>
          <span className="sa-settings-row-value">{editing === action ? "Press a key…" : keyLabel(bindings[action])}</span>
        </button>
      ))}
      <button type="button" className="sa-settings-row" onClick={() => save({ ...DEFAULT_BINDINGS })}>Reset controls</button>
      <p role="status">{message}</p>
      </section>
      <ControllerHelp />
    </>
  );
}

/** For a touch screen: which thumb gets the stick, and how big the keys are. */
export function StackAcresStickSideSetting() {
  const { side, offered } = useStickSide();
  const size = useKeySize();
  const style = useStickStyle();
  if (!offered) return null;
  return (
    <>
      <button type="button" className="sa-settings-row" aria-label={`Thumb stick: ${side} side`} onClick={() => saveStickSide(side === "left" ? "right" : "left")}>
        <span className="sa-settings-row-label">Thumb stick</span>
        <span className="sa-settings-row-value">{side === "left" ? "Left side" : "Right side"}</span>
      </button>
      <button type="button" className="sa-settings-row" aria-label={`Stick centre: ${style === "fixed" ? "stays put" : "follows your thumb"}`} onClick={() => saveStickStyle(style === "fixed" ? "floating" : "fixed")}>
        <span className="sa-settings-row-label">Stick centre</span>
        <span className="sa-settings-row-value">{style === "fixed" ? "Stays put" : "Follows your thumb"}</span>
      </button>
      <button type="button" className="sa-settings-row" aria-label={`Button size: ${size}`} onClick={() => saveKeySize(size === "normal" ? "large" : "normal")}>
        <span className="sa-settings-row-label">Button size</span>
        <span className="sa-settings-row-value">{size === "normal" ? "Normal" : "Large"}</span>
      </button>
    </>
  );
}

/** Whether a tool landing is felt. A phone buzzes and a controller rumbles, so this is offered everywhere. */
export function StackAcresBuzzSetting() {
  const buzz = useBuzz();
  return (
    <button type="button" className="sa-settings-row" aria-pressed={buzz === "on"} onClick={() => saveBuzz(buzz === "on" ? "off" : "on")}>
      <span className="sa-settings-row-label">Vibration</span>
      <span className="sa-settings-row-value">{buzz === "on" ? "On" : "Off"}</span>
    </button>
  );
}

/** What each controller button does, named as the controller in the hand names them. */
function ControllerHelp() {
  const family = usePadFamily();
  const confirm = usePadConfirm();
  const names = PAD_NAMES[family];
  return (
    <section className="sa-controls-help sa-desktop-control" aria-label="Controller">
      <h3>Controller</h3>
      <p>Plug one in or pair it, then press any button on it.</p>
      <button type="button" className="sa-settings-row" aria-label={`Confirm button: ${confirm === "lower" ? names.use : names.cancel}`} onClick={() => savePadConfirm(confirm === "lower" ? "right" : "lower")}>
        <span className="sa-settings-row-label">Confirm button</span>
        <span className="sa-settings-row-value">{confirm === "lower" ? `${names.use} (lower)` : `${names.cancel} (right)`}</span>
      </button>
      <dl className="sa-pad-help">
        {padHelp(family, confirm === "right").map(([button, does]) => (
          <div key={does}><dt>{button}</dt><dd>{does}</dd></div>
        ))}
      </dl>
    </section>
  );
}

/** What each gesture does, on a device with a screen to touch. */
function TouchHelp() {
  const { offered } = useStickSide();
  if (!offered) return null;
  return (
    <section className="sa-controls-help" aria-label="Touch">
      <h3>Touch</h3>
      <dl className="sa-pad-help">
        {TOUCH_HELP.map(([gesture, does]) => (
          <div key={gesture}><dt>{gesture}</dt><dd>{does}</dd></div>
        ))}
      </dl>
    </section>
  );
}
