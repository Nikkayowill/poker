import { gameHourAt } from "@/lib/stackacres/clock";

type TimeOfDay = "day" | "dusk" | "night";

// iOS ignores `audio.volume`, so the quiet mix is baked into the files.
const MUSIC_CONFIG: Record<TimeOfDay, { file: string; fadeTime: number }> = {
  day: { file: "/audio/stackacres/day.mp3", fadeTime: 2000 },
  dusk: { file: "/audio/stackacres/dusk.mp3", fadeTime: 2000 },
  night: { file: "/audio/stackacres/night.mp3", fadeTime: 2000 },
};

let currentTrack: HTMLAudioElement | null = null;

const levels = new WeakMap<HTMLAudioElement, number>();
let roomGain = 1;
let duckGain = 1;
let mixGain = 1;
let mixTimer: ReturnType<typeof setInterval> | null = null;
let duckId = 0;
let musicEnabled = true;
let globalMuteEnabled = false;
/** Goes up on every stop and mute, so a track still loading then knows not to start. */
let stops = 0;

export function initStackAcresMusic(): void {
  if (typeof window === "undefined") return;

  try {
    const storedMute = localStorage.getItem("soundMuted");
    globalMuteEnabled = storedMute === "true";
  } catch {
  }

  try {
    const musicMute = localStorage.getItem("stackacresMusicMuted");
    musicEnabled = musicMute !== "true";
  } catch {
  }
}

export function timeOfDay(hour: number = gameHourAt(Date.now(), 0)): TimeOfDay {
  if (hour >= 6 && hour < 18) return "day";
  if (hour >= 18 && hour < 21) return "dusk";
  return "night";
}

export async function playStackAcresMusic(tod?: TimeOfDay): Promise<void> {
  if (typeof window === "undefined") return;
  if (!musicEnabled || globalMuteEnabled) return;

  const targetTod = tod || timeOfDay();
  const config = MUSIC_CONFIG[targetTod];

  if (currentTrack?.src.includes(config.file) && !currentTrack.paused) {
    return;
  }

  const nextTrack = new Audio(config.file);
  nextTrack.loop = true;
  setLevel(nextTrack, 0);
  const asked = stops;

  try {
    const playPromise = nextTrack.play();
    if (playPromise) await playPromise;
    // A slow phone can take seconds to start a track, long enough to have left the farm.
    if (asked !== stops) {
      nextTrack.pause();
      return;
    }

    if (currentTrack && !currentTrack.paused) {
      crossfade(currentTrack, nextTrack, config.fadeTime);
    } else {
      fadeIn(nextTrack, config.fadeTime);
    }

    currentTrack = nextTrack;
  } catch (err) {
    // Autoplay might be blocked; next gesture will try again
    console.debug("StackAcres music playback failed:", err);
    nextTrack.pause();
  }
}

export function stopStackAcresMusic(): void {
  roomGain = 1;
  duckGain = 1;
  mixGain = 1;
  duckId++;
  stops++;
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

export function setStackAcresMusicMuted(muted: boolean): void {
  musicEnabled = !muted;

  if (musicEnabled) {
    void playStackAcresMusic();
    return;
  }
  stops++;
  if (currentTrack) {
    const fading = currentTrack;
    currentTrack = null;
    void fadeOut(fading);
  }
}

export function setStackAcresMusicRoomGain(gain: number, rampMs = 1200): void {
  roomGain = Math.min(1, Math.max(0, gain));
  remix(rampMs);
}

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

function setLevel(audio: HTMLAudioElement, fraction: number): void {
  levels.set(audio, fraction);
  audio.volume = fraction * mixGain;
}

const FADE_OUT_MS = 400;

function fadeOut(audio: HTMLAudioElement): Promise<void> {
  return new Promise((resolve) => {
    const startLevel = levels.get(audio) ?? 1;
    const startTime = Date.now();

    const fadeInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / FADE_OUT_MS, 1);
      setLevel(audio, startLevel * (1 - progress));

      if (progress >= 1) {
        clearInterval(fadeInterval);
        audio.pause();
        audio.currentTime = 0;
        resolve();
      }
    }, 16);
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
  }, 16);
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
  }, 16);
}
