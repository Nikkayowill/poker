import {
  AUDIBLE_EFFECTS,
  CHROME_EFFECTS,
  SOUND_FILES,
  SOUND_REPEAT,
  soundGain,
  type SoundEffect,
} from "./manifest";
import { respectSilentSwitch } from "./audio-session";
import { noteSound } from "./sound-count";

export type { SoundEffect };

let enabled = true;
const players = new Map<SoundEffect, HTMLAudioElement>();
let primed = false;

function playerFor(effect: SoundEffect): HTMLAudioElement | null {
  const cached = players.get(effect);
  if (cached) return cached;
  const src = SOUND_FILES[effect];
  if (!src) return null;
  const audio = new Audio(src);
  audio.preload = "auto";
  audio.volume = soundGain(effect);
  players.set(effect, audio);
  return audio;
}

/** Builds and loads the elements up front; only play() needs a gesture. */
function prime(effects: readonly SoundEffect[]) {
  if (typeof window === "undefined") return;
  for (const effect of effects) playerFor(effect);
}

function primeChromeOnce() {
  if (primed) return;
  primed = true;
  prime(CHROME_EFFECTS);
}

export function primeTableSounds() {
  prime(AUDIBLE_EFFECTS);
}

if (typeof window !== "undefined") {
  respectSilentSwitch();
  primeChromeOnce();
}

export function setSoundEnabled(value: boolean) {
  enabled = value;
}

function fire(audio: HTMLAudioElement) {
  if (audio.readyState > 0) audio.currentTime = 0;
  void audio.play().catch(() => {
    // Autoplay can still be blocked before any gesture reaches this tab;
    // the next real interaction will succeed, nothing to recover here.
  });
}

export function playSound(effect: SoundEffect) {
  if (!enabled) return;
  const audio = playerFor(effect);
  if (!audio) return;
  noteSound();
  fire(audio);

  const repeat = SOUND_REPEAT[effect];
  if (!repeat) return;
  for (let i = 1; i < repeat.times; i++) {
    setTimeout(() => {
      if (!enabled) return;
      fire(audio);
    }, repeat.gapMs * i);
  }
}
