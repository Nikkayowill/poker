/** The typing sound of a dialog box: six keystroke recordings, pitched to whoever is talking. */

/** Where the sound goes. Phaser's `this.sound` fits as it is, when the game has Web Audio on. */
export interface DialogSoundOutput {
  context: AudioContext;
  destination: AudioNode;
  /** Phaser's word for a browser that has not let sound start yet. */
  locked?: boolean;
}

export const KEY_FILES = Array.from({ length: 6 }, (_, i) => `/audio/stackacres/sfx/keys/creamy_key_0${i + 1}.wav`);

/** Base pitches in cents to give a villager: small and cute, ordinary, or large and grumpy. */
export const VILLAGER_PITCH = { small: 300, standard: 0, large: -340 } as const;

const GAIN = 0.4;
const DETUNE_CENTS = 45;
const VOLUME_SPREAD = 0.1;
/** Text quicker than this per character counts as fast, and only every other letter sounds. */
const FAST_MS = 60;
/** Keys are booked this far ahead on the audio clock, so an uneven frame does not make uneven typing. */
const AHEAD_MS = 50;
/** A key this late is dropped. Playing a backlog would set it all off at once. */
const LATE_MS = 100;

/** [color=red], [/color], <b>, {pause:300} and the like. */
const TAG = /\[\/?[a-z][^[\]]*\]|<\/?[a-z][^<>]*>|\{\/?[a-z][^{}]*\}/gi;
const SPOKEN = /[\p{L}\p{N}]/u;

/** When each keystroke of a line sounds. `typedAt` is when each character of `text` appears, in milliseconds. */
export function keystrokes(text: string, typedAt: readonly number[]): number[] {
  // Blanked rather than cut out, so the letters keep their place in `typedAt`.
  const spoken = text.replace(TAG, (tag) => " ".repeat(tag.length));
  const out: number[] = [];
  let skipped = true;
  for (let i = 0; i < spoken.length; i += 1) {
    if (!SPOKEN.test(spoken[i])) continue;
    const fast = typedAt[i] - (typedAt[i - 1] ?? 0) < FAST_MS;
    skipped = fast && !skipped;
    if (!skipped) out.push(typedAt[i]);
  }
  return out;
}

export interface SpokenLine {
  /** Call every frame with how long the line has been typing. */
  advance(elapsedMs: number): void;
}

export class DialogAudioController {
  muted = false;
  private output: DialogSoundOutput | null = null;
  private keys: readonly AudioBuffer[] = [];
  private bag: number[] = [];
  private lastKey = -1;
  private current: SpokenLine | null = null;

  constructor(private readonly random: () => number = Math.random) {}

  /** Plugs in the sound and loads the six keys, unless they are already loaded. Null unplugs it. */
  async attach(output: DialogSoundOutput | null, keys?: readonly AudioBuffer[]): Promise<void> {
    this.output = output;
    this.keys = keys ?? [];
    if (!output || keys) return;
    const loaded = await Promise.all(KEY_FILES.map(async (file) => {
      const response = await fetch(file);
      if (!response.ok) throw new Error(`${response.status} ${file}`);
      return output.context.decodeAudioData(await response.arrayBuffer());
    }));
    if (this.output === output) this.keys = loaded;
  }

  /** Starts a line. Only the newest line is heard. `pitch` is the speaker's base pitch in cents. */
  startLine(text: string, typedAt: readonly number[], pitch: number = VILLAGER_PITCH.standard): SpokenLine {
    const times = keystrokes(text, typedAt);
    let next = 0;
    let startedAt: number | null = null;
    const line: SpokenLine = {
      advance: (elapsedMs) => {
        if (this.current !== line) return;
        const output = this.audible();
        if (!output) {
          // These letters went by in silence. They are spent, not saved for when the sound comes on.
          while (next < times.length && times[next] <= elapsedMs) next += 1;
          startedAt = null;
          return;
        }
        const now = output.context.currentTime;
        const expected = now - elapsedMs / 1000;
        if (startedAt === null || Math.abs(startedAt - expected) > LATE_MS / 1000) startedAt = expected;
        for (; next < times.length && times[next] <= elapsedMs + AHEAD_MS; next += 1) {
          if (elapsedMs - times[next] > LATE_MS) continue;
          this.press(output, Math.max(now, startedAt + times[next] / 1000), pitch);
        }
      },
    };
    this.current = line;
    return line;
  }

  /** A suspended context holds on to everything it is given and plays it all on the first click, so it gets nothing. */
  private audible(): DialogSoundOutput | null {
    const { output } = this;
    if (this.muted || !this.keys.length || !output || output.locked || output.context.state !== "running") return null;
    return output;
  }

  /** One press on its own nodes, so it always rings out whatever is pressed after it. */
  private press({ context, destination }: DialogSoundOutput, at: number, pitch: number) {
    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = this.keys[this.nextKey()];
    // Cents as a playback rate, because Safari has no `detune` on a buffer source.
    source.playbackRate.value = 2 ** ((pitch + this.spread(DETUNE_CENTS)) / 1200);
    level.gain.value = GAIN * (1 + this.spread(VOLUME_SPREAD));
    source.connect(level).connect(destination);
    source.onended = () => level.disconnect();
    source.start(at);
  }

  private spread(most: number): number {
    return (this.random() * 2 - 1) * most;
  }

  /** Every key once in a random order, then again, and never the same one twice running. */
  private nextKey(): number {
    if (!this.bag.length) {
      this.bag = this.keys.map((_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      if (this.bag.length > 1 && this.bag.at(-1) === this.lastKey) this.bag.unshift(this.bag.pop()!);
    }
    this.lastKey = this.bag.pop()!;
    return this.lastKey;
  }
}

/** The one the StackAcres dialog boxes talk through. */
export const dialogAudio = new DialogAudioController();
