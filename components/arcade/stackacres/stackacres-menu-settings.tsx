"use client";

import { toggleSound } from "@/lib/audio/ui-sounds";
import { StackAcresBuzzSetting, StackAcresKeyboardSettings, StackAcresStickSideSetting } from "../stackacres-td/keyboard-settings";
import { StackAcresFullscreenRow } from "./fullscreen-controls";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

function SoundRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="sa-settings-row" onClick={onToggle}>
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
  return (
    <div>
      <SoundRow label="Sound effects" on={soundEnabled} onToggle={() => { toggleSound(); onToggleSound(); }} />
      <SoundRow label="Farm music" on={musicOn} onToggle={onToggleMusic} />
      <StackAcresFullscreenRow />
      <StackAcresStickSideSetting />
      <StackAcresBuzzSetting />
      <StackAcresKeyboardSettings />
    </div>
  );
}
