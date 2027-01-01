"use client";

import { useRef } from "react";
import { useTouchScreen } from "../stackacres-td/page-pref";
import { toggleSound } from "@/lib/audio/ui-sounds";
import { StackAcresBuzzSetting, StackAcresKeyboardSettings, StackAcresStickSideSetting } from "../stackacres-td/controls-settings";
import { StackAcresFullscreenRow } from "./fullscreen-controls";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

function SoundRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="sa-settings-row" aria-label={label} aria-pressed={on} onClick={onToggle}>
      <StackAcresPixelIcon name={on ? "sound" : "mute"} />
      <span className="sa-settings-row-label">{label}</span>
      <span className="sa-settings-row-value">{on ? "On" : "Off"}</span>
    </button>
  );
}

export function StackAcresMenuSettings({ soundEnabled, onToggleSound, musicOn, onToggleMusic }: {
  soundEnabled: boolean;
  onToggleSound: () => void;
  musicOn: boolean;
  onToggleMusic: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const touch = useTouchScreen();

  // Keep the shared controls mounted. A shortcut also moves the keyboard and gamepad
  // to the first setting, even when the introduction fills a short landscape screen.
  function jump(selector: string) {
    const section = menu.current?.querySelector<HTMLElement>(selector);
    const first = section?.querySelector("button");
    if (!section || !first) return;
    first.focus({ preventScroll: true });
    section.scrollIntoView({ block: "start" });
    first.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className="sa-farm-settings" ref={menu}>
      <nav aria-label="Settings shortcuts">
        {touch && <button type="button" onClick={() => jump(".sa-farm-touch")}>Touch</button>}
        <button type="button" className="sa-farm-keys-link" onClick={() => jump(".sa-keyboard-settings")}>Keyboard</button>
        <button type="button" onClick={() => jump('.sa-controls-help[aria-label="Controller"]')}>Controller</button>
      </nav>
      <section aria-label="General">
        <h3>General</h3>
        <SoundRow label="Sound effects" on={soundEnabled} onToggle={() => { toggleSound(); onToggleSound(); }} />
        <SoundRow label="Farm music" on={musicOn} onToggle={onToggleMusic} />
        <StackAcresFullscreenRow />
        <StackAcresBuzzSetting />
      </section>
      {touch && (
        <section className="sa-farm-touch" aria-label="Touch settings">
          <h3>Touch settings</h3>
          <StackAcresStickSideSetting />
        </section>
      )}
      <StackAcresKeyboardSettings />
      <button type="button" className="sa-farm-settings-top" onClick={() => jump("nav")}>Back to top</button>
    </div>
  );
}
