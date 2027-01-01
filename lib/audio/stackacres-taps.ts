import { respectSilentSwitch } from "./audio-session";
import { dialogAudio } from "./dialog-audio";
import { soundCount } from "./sound-count";

/**
 * One note of a small wooden instrument. `bend` is how far off pitch the note starts before it settles, which is what
 * makes it pop. `knock` is the short scrape of the striker.
 */
interface Note {
  at: number;
  hz: number;
  decay: number;
  level: number;
  bend?: number;
  knock?: number;
}

/** The sound each kind of tap makes, all from the same instrument so they belong together. */
export const TAPS = {
  tap: { gain: 0.5, climbs: true, notes: [{ at: 0, hz: 523.25, decay: 0.045, level: 1, bend: 0.07, knock: 0.35 }] },
  confirm: {
    gain: 0.55,
    climbs: true,
    notes: [
      { at: 0, hz: 523.25, decay: 0.05, level: 0.8, bend: 0.06, knock: 0.3 },
      { at: 0.055, hz: 783.99, decay: 0.075, level: 1 },
    ],
  },
  close: {
    gain: 0.4,
    climbs: false,
    notes: [
      { at: 0, hz: 659.25, decay: 0.035, level: 0.8, knock: 0.25 },
      { at: 0.05, hz: 440, decay: 0.05, level: 1 },
    ],
  },
  tab: { gain: 0.35, climbs: true, notes: [{ at: 0, hz: 880, decay: 0.022, level: 1, bend: 0.03, knock: 0.6 }] },
  toggle: {
    gain: 0.4,
    climbs: true,
    notes: [
      { at: 0, hz: 587.33, decay: 0.025, level: 0.7, knock: 0.5 },
      { at: 0.035, hz: 880, decay: 0.04, level: 1 },
    ],
  },
  world: { gain: 0.22, climbs: true, notes: [{ at: 0, hz: 587.33, decay: 0.032, level: 1, bend: -0.3 }] },
  denied: {
    gain: 0.4,
    climbs: false,
    notes: [
      { at: 0, hz: 311.13, decay: 0.04, level: 1, knock: 0.2 },
      { at: 0.085, hz: 261.63, decay: 0.06, level: 0.9 },
    ],
  },
} as const satisfies Record<string, { gain: number; climbs: boolean; notes: readonly Note[] }>;

export type TapKind = keyof typeof TAPS;

const PEAK = 0.5;
const ATTACK_S = 0.002;
const BEND_S = 0.012;
const KNOCK_S = 0.004;
/** A struck bar rings a second, higher note that dies much sooner. */
const OVERTONE = 3.93;

/** The samples for one kind of tap, peaking at -6 dBFS. */
export function renderTap(kind: TapKind, rate: number): Float32Array<ArrayBuffer> {
  const notes: readonly Note[] = TAPS[kind].notes;
  const seconds = Math.max(...notes.map((note) => note.at + note.decay * 5));
  const out = new Float32Array(Math.ceil(seconds * rate));
  // Seeded, so a tap is the same sound every visit.
  let seed = 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const note of notes) {
    let phase = 0;
    let soft = 0;
    for (let i = Math.floor(note.at * rate); i < out.length; i += 1) {
      const t = i / rate - note.at;
      if (t < 0) continue;
      phase += (2 * Math.PI * note.hz * (1 + (note.bend ?? 0) * Math.exp(-t / BEND_S))) / rate;
      const body = Math.sin(phase) * Math.exp(-t / note.decay);
      const ring = 0.22 * Math.sin(phase * OVERTONE) * Math.exp(-t / (note.decay * 0.3));
      soft += 0.45 * (noise() - soft);
      const knock = (note.knock ?? 0) * soft * Math.exp(-t / KNOCK_S);
      out[i] += note.level * Math.min(1, t / ATTACK_S) * (body + ring + knock);
    }
  }
  const loudest = out.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  const tail = Math.floor(0.008 * rate);
  for (let i = 0; i < out.length; i += 1) out[i] *= (PEAK / loudest) * Math.min(1, (out.length - 1 - i) / tail);
  return out;
}

/** A pentatonic scale, so any run of taps is in tune with itself. */
const SCALE = [0, 2, 4, 7, 9, 12];
/** Taps closer together than this are one run. */
export const RUN_GAP_MS = 900;

/** How far up the scale the nth tap of a run sits. It goes up and comes back, so it never turns shrill. */
export function runRate(n: number): number {
  const top = SCALE.length - 1;
  const i = n % (top * 2);
  return 2 ** (SCALE[i <= top ? i : top * 2 - i] / 12);
}

const TAPPABLE =
  'button, a[href], input, select, textarea, summary, label, [role="button"], [role="tab"], [role="radio"], ' +
  '[role="switch"], [role="option"], [role="menuitem"], [data-tap]';
const CLOSES = /^(close|back|cancel|dismiss|done|not now|never mind)\b/i;
/** A label and its checkbox both get the click. */
const SAME_TAP_MS = 60;
const SLOP_PX = 12;

export function tapKind(el: Pick<Element, "getAttribute" | "matches" | "textContent">): TapKind {
  const named = el.getAttribute("data-tap");
  if (named && named in TAPS) return named as TapKind;
  if (el.matches(':disabled, [aria-disabled="true"]')) return "denied";
  if (el.matches(".modal-close") || CLOSES.test((el.getAttribute("aria-label") ?? el.textContent ?? "").trim())) return "close";
  if (el.matches('[role="tab"], [role="radio"], summary, select')) return "tab";
  if (el.matches('[role="switch"], [aria-pressed], input[type="checkbox"], input[type="radio"]')) return "toggle";
  if (el.matches(".sa-cta")) return "confirm";
  return "tap";
}

let ctx: AudioContext | null = null;
let muted = false;
let lastAt = -Infinity;
let run = 0;
const buffers = new Map<TapKind, AudioBuffer>();

export function setTapsMuted(value: boolean) {
  muted = value;
  dialogAudio.muted = value;
}

function start(buffer: AudioBuffer, gain: number, rate: number) {
  if (!ctx) return;
  const level = ctx.createGain();
  level.gain.value = gain;
  level.connect(ctx.destination);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.connect(level);
  source.onended = () => level.disconnect();
  source.start();
}

function play(kind: TapKind) {
  const buffer = buffers.get(kind);
  const now = performance.now();
  if (muted || !ctx || !buffer || now - lastAt < SAME_TAP_MS) return;
  const { gain, climbs } = TAPS[kind];
  if (climbs) run = now - lastAt < RUN_GAP_MS ? run + 1 : 0;
  lastAt = now;
  start(buffer, gain, climbs ? runRate(run) : 1);
}

/** Plays once the tap's own handlers have run, and only if none of them made a sound. */
export function answerTap(kind: TapKind, since = soundCount()) {
  if (!ctx) return;
  setTimeout(() => {
    if (soundCount() === since) play(kind);
  }, 0);
}

function wake() {
  if (!ctx) {
    respectSilentSwitch();
    ctx = new AudioContext();
    for (const kind of Object.keys(TAPS) as TapKind[]) {
      const samples = renderTap(kind, ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      buffers.set(kind, buffer);
    }
    dialogAudio
      .attach({ context: ctx, destination: ctx.destination })
      .catch((error: unknown) => console.error("Dialog typing sounds did not load", error));
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
}

const tappable = (target: EventTarget | null) => (target instanceof Element ? target.closest(TAPPABLE) : null);

/** Gives every press on the page a sound. Returns the call that stops it. */
export function listenForTaps(page: Window): () => void {
  let down = { x: 0, y: 0, sounds: 0 };
  const onDown = (event: PointerEvent) => {
    wake();
    down = { x: event.clientX, y: event.clientY, sounds: soundCount() };
  };
  const onClick = (event: MouseEvent) => {
    const el = tappable(event.target);
    if (!el) return;
    const kind = tapKind(el);
    // A held key can make its own sound on the way down, so a pointer's click counts from the press.
    if (kind !== "denied") answerTap(kind, event.detail > 0 ? down.sounds : soundCount());
  };
  // A disabled button never gets a click, so it is answered when the finger lifts.
  const onUp = (event: PointerEvent) => {
    const el = tappable(event.target);
    if (!el || tapKind(el) !== "denied") return;
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) <= SLOP_PX) answerTap("denied", down.sounds);
  };
  // A sheet's backdrop closes it on mousedown and is gone before any click.
  const onMouseDown = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.matches(".sa-sheet-scrim")) answerTap("close");
  };
  const onKey = () => wake();

  page.addEventListener("pointerdown", onDown, true);
  page.addEventListener("pointerup", onUp, true);
  page.addEventListener("mousedown", onMouseDown, true);
  page.addEventListener("click", onClick, true);
  page.addEventListener("keydown", onKey, true);
  return () => {
    page.removeEventListener("pointerdown", onDown, true);
    page.removeEventListener("pointerup", onUp, true);
    page.removeEventListener("mousedown", onMouseDown, true);
    page.removeEventListener("click", onClick, true);
    page.removeEventListener("keydown", onKey, true);
    void ctx?.close().catch(() => {});
    ctx = null;
    void dialogAudio.attach(null);
    buffers.clear();
  };
}
