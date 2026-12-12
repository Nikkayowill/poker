/**
 * StackAcres background music: loops ambient tracks keyed to time of day.
 *
 * Music is separate from SFX: players expect background music to keep playing
 * across multiple taps/actions, while SFX are one-shot cues. The system respects
 * the global mute setting (which SFX obey via playSound) and persists a
 * separate mute toggle for music itself.
 */

import { gameHourAt } from "@/lib/stackacres/clock";

type TimeOfDay = "day" | "dusk" | "night";

// The tracks are levelled in the files themselves (about -36dB average), well
// under the farm's sound effects. iOS ignores `audio.volume`, so a quieter
// mix has to be baked in rather than set here.
const MUSIC_CONFIG: Record<TimeOfDay, { file: string; fadeTime: number }> = {
  day: { file: "/audio/stackacres/day.mp3", fadeTime: 2000 },
  dusk: { file: "/audio/stackacres/dusk.mp3", fadeTime: 2000 },
  night: { file: "/audio/stackacres/night.mp3", fadeTime: 2000 },
};

let currentTrack: HTMLAudioElement | null = null;

// Where the listener is and whether the shop speaker is talking. A track's own fade is a fraction of full
// level; what reaches the speakers is that fraction times `mixGain`, which eases toward the room's level
// and the speaker's duck. (iOS ignores `audio.volume`, so there the music plays at one level throughout.)
const levels = new WeakMap<HTMLAudioElement, number>();
let roomGain = 1;
let duckGain = 1;
let mixGain = 1;
let mixTimer: ReturnType<typeof setInterval> | null = null;
let duckId = 0;
let musicEnabled = true; // Separate from SFX mute; persisted to localStorage
let globalMuteEnabled = false;

/**
 * Initialize the music system and apply stored preferences.
 * Call once on app mount.
 */
export function initStackAcresMusic(): void {
  if (typeof window === "undefined") return;

  // Check if app-wide mute is on (from lib/audio/sound-effects)
  try {
    const storedMute = localStorage.getItem("soundMuted");
    globalMuteEnabled = storedMute === "true";
  } catch {
    // localStorage might be blocked
  }

  // Check if music itself is muted (separate toggle)
  try {
    const musicMute = localStorage.getItem("stackacresMusicMuted");
    musicEnabled = musicMute !== "true";
  } catch {
    // localStorage might be blocked
  }
}

/**
 * Which track a farm clock hour (lib/stackacres/clock.ts, 0 to 24) gets:
 * - day: 6am - 5:59pm (6 to 18, 12 hours)
 * - dusk: 6pm - 8:59pm (18 to 21, 3 hours)
 * - night: 9pm - 5:59am (21 to 6, 9 hours)
 * With no hour, it reads the shared clock before any sleep has moved it.
 */
export function timeOfDay(hour: number = gameHourAt(Date.now(), 0)): TimeOfDay {
  if (hour >= 6 && hour < 18) return "day";
  if (hour >= 18 && hour < 21) return "dusk";
  return "night";
}

/**
 * Start or switch the background music track. Crossfades between the old and
 * new track if one is already playing. Safe to call repeatedly (e.g., every
 * frame or on a timer) — the system does nothing if the track is already
 * correct.
 *
 * @param tod Time of day to play music for (defaults to current time)
 */
export async function playStackAcresMusic(tod?: TimeOfDay): Promise<void> {
  if (typeof window === "undefined") return;
  if (!musicEnabled || globalMuteEnabled) return;

  const targetTod = tod || timeOfDay();
  const config = MUSIC_CONFIG[targetTod];

  // Already playing the right track, nothing to do
  if (currentTrack?.src.includes(config.file) && !currentTrack.paused) {
    return;
  }

  const nextTrack = new Audio(config.file);
  nextTrack.loop = true;
  setLevel(nextTrack, 0); // Start muted for crossfade

  try {
    // Start the new track and let it buffer
    const playPromise = nextTrack.play();
    if (playPromise) await playPromise;

    // Crossfade: old track out, new track in
    if (currentTrack && !currentTrack.paused) {
      crossfade(currentTrack, nextTrack, config.fadeTime);
    } else {
      // No old track, just fade in the new one
      fadeIn(nextTrack, config.fadeTime);
    }

    currentTrack = nextTrack;
  } catch (err) {
    // Autoplay might be blocked; next gesture will try again
    console.debug("StackAcres music playback failed:", err);
    nextTrack.pause();
  }
}

/**
 * Stop all background music and clean up. Call on component unmount.
 */
export function stopStackAcresMusic(): void {
  // Nothing carries over to the next visit: it starts outdoors, with the speaker quiet.
  roomGain = 1;
  duckGain = 1;
  mixGain = 1;
  duckId++;
  if (mixTimer) {
    clearInterval(mixTimer);
    mixTimer = null;
  }
  if (currentTrack) {
    currentTrack.pause();
    currentTrack.currentTime = 0;
    currentTrack = null;
  }
}

/**
 * Mute or unmute the music, and stop or resume playback to match.
 *
 * Muting fades out rather than cutting instantly -- this is a deliberate tap,
 * not the page going away, so an abrupt stop reads as broken rather than
 * intentional. `stopStackAcresMusic` (a hard stop) is for unmount instead.
 *
 * It does NOT persist: the preference is owned by the component's
 * `useStoredPreference`, which is the app's one idiom for a stored value that
 * also drives a module outside React. This used to be a toggle that wrote
 * storage itself, which meant the stored value and the module flag could be
 * set from two places and the HUD icon was derived from a return value the
 * caller then negated twice -- it painted the state it had just left.
 */
export function setStackAcresMusicMuted(muted: boolean): void {
  musicEnabled = !muted;

  if (musicEnabled) {
    void playStackAcresMusic();
  } else if (currentTrack) {
    const fading = currentTrack;
    currentTrack = null;
    void fadeOut(fading, 400);
  }
}

/**
 * Update global mute state (called from the app-wide sound preference).
 * This is read-only from StackAcres's perspective — the app-shell owns it.
 */
export function setGlobalMute(muted: boolean): void {
  globalMuteEnabled = muted;
  if (!muted && musicEnabled) {
    void playStackAcresMusic();
  } else if (muted) {
    stopStackAcresMusic();
  }
}

/** Walking into a building turns the score down; walking out turns it back up. `gain` is 0 to 1. */
export function setStackAcresMusicRoomGain(gain: number, rampMs = 1200): void {
  roomGain = Math.min(1, Math.max(0, gain));
  remix(rampMs);
}

/** Turns the score down to `depth` of what it was for `holdMs`, then eases it back over `backMs`. A later duck
 *  takes over from an earlier one. */
export function duckStackAcresMusic(holdMs: number, depth = 0.5, backMs = 900): void {
  const id = ++duckId;
  duckGain = Math.min(1, Math.max(0, depth));
  remix(250);
  setTimeout(() => {
    if (id !== duckId) return;
    duckGain = 1;
    remix(backMs);
  }, holdMs);
}

/** Eases `mixGain` to the room's level times the duck, and puts the playing track at it. */
function remix(rampMs: number): void {
  if (mixTimer) clearInterval(mixTimer);
  const from = mixGain;
  const to = roomGain * duckGain;
  const startTime = Date.now();
  const apply = () => {
    if (currentTrack) currentTrack.volume = (levels.get(currentTrack) ?? 1) * mixGain;
  };
  if (rampMs <= 0 || from === to) {
    mixGain = to;
    mixTimer = null;
    apply();
    return;
  }
  mixTimer = setInterval(() => {
    const progress = Math.min((Date.now() - startTime) / rampMs, 1);
    mixGain = from + (to - from) * progress;
    apply();
    if (progress >= 1 && mixTimer) {
      clearInterval(mixTimer);
      mixTimer = null;
    }
  }, 16);
}

/** A track's own fade level (0 to 1), as heard at the current mix. */
function setLevel(audio: HTMLAudioElement, fraction: number): void {
  levels.set(audio, fraction);
  audio.volume = fraction * mixGain;
}

// Internal helpers for crossfading

function fadeOut(
  audio: HTMLAudioElement,
  durationMs: number,
): Promise<void> {
  return new Promise((resolve) => {
    const startLevel = levels.get(audio) ?? 1;
    const startTime = Date.now();

    const fadeInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      setLevel(audio, startLevel * (1 - progress));

      if (progress >= 1) {
        clearInterval(fadeInterval);
        audio.pause();
        audio.currentTime = 0;
        resolve();
      }
    }, 16); // ~60fps
  });
}

function fadeIn(audio: HTMLAudioElement, durationMs: number): void {
  const startTime = Date.now();

  const fadeInterval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / durationMs, 1);
    setLevel(audio, progress);

    if (progress >= 1) {
      clearInterval(fadeInterval);
    }
  }, 16); // ~60fps
}

function crossfade(
  oldTrack: HTMLAudioElement,
  newTrack: HTMLAudioElement,
  durationMs: number,
): void {
  const startTime = Date.now();

  const crossfadeInterval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / durationMs, 1);

    setLevel(oldTrack, 1 - progress);
    setLevel(newTrack, progress);

    if (progress >= 1) {
      clearInterval(crossfadeInterval);
      oldTrack.pause();
      oldTrack.currentTime = 0;
    }
  }, 16); // ~60fps
}
