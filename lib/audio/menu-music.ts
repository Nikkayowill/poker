import {
  MENU_MUSIC_GAIN,
  MENU_MUSIC_METADATA,
  MENU_MUSIC_TRACKS,
} from "./music-manifest";
import { respectSilentSwitch } from "./audio-session";

let enabled = true;
let suppressed = false;
let player: HTMLAudioElement | null = null;
let fadeHandle: number | null = null;
// Set only when autoplay policy blocked play(). The next gesture on the page retries it once.
let pendingStart = false;

// One element is reused for the whole playlist: autoplay permission belongs to an element that has already played.
let queue: number[] = [];
let current = -1;

const FADE_MS = 700;
const FADE_STEPS = 14;

function shuffleIndices(
  count: number,
  random: () => number = Math.random,
): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The next track's src, advancing the cycle. Null when there is no playlist. */
function nextTrack(): string | null {
  if (MENU_MUSIC_TRACKS.length === 0) return null;
  if (queue.length === 0) {
    queue = shuffleIndices(MENU_MUSIC_TRACKS.length);
    // A fresh cycle opening on the track that just ended would play it twice
    // in a row, which is the one thing a shuffle is expected not to do.
    if (queue.length > 1 && queue[0] === current) {
      [queue[0], queue[1]] = [queue[1], queue[0]];
    }
  }
  current = queue.shift() as number;
  return MENU_MUSIC_TRACKS[current];
}

function ensurePlayer(): HTMLAudioElement | null {
  if (player) return player;
  const first = nextTrack();
  if (first === null) return null;
  const audio = new Audio(first);
  // A single-track playlist loops itself. A real one must not, or `ended`
  // never fires and the first track is the only one anybody ever hears.
  audio.loop = MENU_MUSIC_TRACKS.length === 1;
  // Not "auto": the tracks are 2-3.5MB and usually cannot play until the first touch anyway.
  audio.preload = "none";
  audio.volume = 0;
  audio.addEventListener("ended", playNextTrack);
  player = audio;
  return audio;
}

/**
 * OS media controls must go through this module: pausing the bare element would be undone by the next
 * startMenuMusic().
 */
function publishMediaSession(state: "playing" | "paused") {
  if (typeof navigator === "undefined") return;
  const session = navigator.mediaSession;
  if (!session) return;
  if (typeof MediaMetadata === "function" && !session.metadata) {
    session.metadata = new MediaMetadata({ ...MENU_MUSIC_METADATA, artwork: [...MENU_MUSIC_METADATA.artwork] });
  }
  session.playbackState = state;
  try {
    session.setActionHandler("play", () => startMenuMusic());
    session.setActionHandler("pause", () => stopMenuMusic());
    session.setActionHandler("stop", () => stopMenuMusic());
    session.setActionHandler("previoustrack", null);
    session.setActionHandler("nexttrack", null);
  } catch {
    // Older engines throw on an action they do not implement rather than
    // ignoring it, and a missing skip button is not worth failing playback for.
  }
}

function clearFade() {
  if (fadeHandle === null) return;
  window.clearInterval(fadeHandle);
  fadeHandle = null;
}

function fadeTo(target: number, onDone?: () => void) {
  const audio = player;
  if (!audio) return;
  clearFade();
  const start = audio.volume;
  let step = 0;
  fadeHandle = window.setInterval(() => {
    step += 1;
    audio.volume = start + (target - start) * (step / FADE_STEPS);
    if (step >= FADE_STEPS) {
      audio.volume = target;
      clearFade();
      onDone?.();
    }
  }, FADE_MS / FADE_STEPS);
}

function playNextTrack() {
  const audio = player;
  if (!audio || !enabled || suppressed) return;
  const src = nextTrack();
  if (src === null) return;
  clearFade();
  audio.src = src;
  audio.volume = 0;
  audio.play()
    .then(() => {
      if (suppressed || !enabled) return;
      publishMediaSession("playing");
      fadeTo(MENU_MUSIC_GAIN);
    })
    .catch(() => {
      pendingStart = enabled && !suppressed;
    });
}

function retryOnGesture() {
  if (!pendingStart) return;
  pendingStart = false;
  startMenuMusic();
}

if (typeof window !== "undefined") {
  respectSilentSwitch();
  window.addEventListener("pointerdown", retryOnGesture, { passive: true });
  window.addEventListener("keydown", retryOnGesture);
}

/** A game with its own title score takes over immediately, including from OS playback controls. */
export function setMenuMusicSuppressed(value: boolean) {
  suppressed = value;
  if (!value) return;
  pendingStart = false;
  clearFade();
  if (player && !player.paused) {
    player.pause();
    player.volume = 0;
    publishMediaSession("paused");
  }
}

export function setMenuMusicEnabled(value: boolean) {
  enabled = value;
  if (!enabled) stopMenuMusic();
}

/** Idempotent: safe to call on every render of the lobby, not just on entry. */
export function startMenuMusic() {
  if (!enabled || suppressed) return;
  const audio = ensurePlayer();
  if (!audio) return;
  if (!audio.paused) return;
  pendingStart = false;
  audio.play()
    .then(() => {
      if (suppressed || !enabled) return;
      publishMediaSession("playing");
      fadeTo(MENU_MUSIC_GAIN);
    })
    .catch(() => {
      pendingStart = enabled && !suppressed;
    });
}

export function stopMenuMusic() {
  pendingStart = false;
  const audio = player;
  if (!audio || audio.paused) return;
  fadeTo(0, () => {
    audio.pause();
    publishMediaSession("paused");
  });
}
