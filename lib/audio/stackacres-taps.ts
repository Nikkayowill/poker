import { respectSilentSwitch } from "./audio-session";
import { dialogAudio } from "./dialog-audio";
import { soundCount } from "./sound-count";

/** The sound each kind of tap makes, from the same Cute & Cozy pack as the farm's own sounds. */
export const TAPS = {
  tap: { file: "pick-note-1", gain: 0.7, rate: 1, climbs: true },
  confirm: { file: "item-collect-5", gain: 1, rate: 1, climbs: true },
  close: { file: "drop-3", gain: 1, rate: 1, climbs: false },
  tab: { file: "tick-3", gain: 0.8, rate: 1, climbs: true },
  toggle: { file: "talk-2", gain: 0.6, rate: 1.2, climbs: true },
  world: { file: "talk-6", gain: 0.3, rate: 1, climbs: true },
  denied: { file: "drop-2", gain: 1, rate: 0.75, climbs: false },
} as const satisfies Record<string, { file: string; gain: number; rate: number; climbs: boolean }>;

export type TapKind = keyof typeof TAPS;

export const tapFile = (kind: TapKind) => `/audio/stackacres/sfx/cozy/${TAPS[kind].file}.mp3`;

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
/** Fetched as the page opens, so that the first tap has something to play. */
const files = new Map<TapKind, Promise<ArrayBuffer>>();

async function fetchTap(kind: TapKind): Promise<ArrayBuffer> {
  const response = await fetch(tapFile(kind));
  if (!response.ok) throw new Error(`${response.status} ${tapFile(kind)}`);
  return response.arrayBuffer();
}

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
  const { gain, rate, climbs } = TAPS[kind];
  if (climbs) run = now - lastAt < RUN_GAP_MS ? run + 1 : 0;
  lastAt = now;
  start(buffer, gain, climbs ? rate * runRate(run) : rate);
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
    const made = ctx;
    for (const [kind, file] of files) {
      // A copy, because decoding uses up the bytes and the page can be left and come back to.
      file
        .then((bytes) => made.decodeAudioData(bytes.slice(0)))
        .then((buffer) => { if (ctx === made) buffers.set(kind, buffer); })
        .catch((error: unknown) => console.error(`The ${kind} sound did not load`, error));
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
  for (const kind of Object.keys(TAPS) as TapKind[]) {
    const file = fetchTap(kind);
    // Reported when it is needed, in `wake`.
    file.catch(() => {});
    files.set(kind, file);
  }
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
