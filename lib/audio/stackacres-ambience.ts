import {
  livestockCue,
  rollGapMs,
  roomCues,
  roomHearsLivestock,
  type AmbienceCue,
  type AmbienceTimeOfDay,
  type SoundRoom,
  type Falling,
} from "@/lib/stackacres/ambience-plan";
import { respectSilentSwitch } from "./audio-session";
import { noteSound } from "./sound-count";

/** Recordings of one sound, cut from the Cute & Cozy pack by art/stackacres-td/audio/cozy.py. */
const cozy = (name: string, takes: number, type = "mp3") =>
  Array.from({ length: takes }, (_, i) => `/audio/stackacres/sfx/cozy/${name}-${i + 1}.${type}`);

const SAMPLE_FILES = {
  bee: cozy("bee", 7),
  break: cozy("break", 3),
  bubble: cozy("bubble", 2),
  cat: cozy("cat", 12),
  chew: cozy("chew", 3),
  chick: cozy("chick", 5),
  chop: cozy("chop", 5),
  cattle: cozy("cow", 11),
  "crop-chop": cozy("crop-chop", 5),
  crunch: cozy("crunch", 4),
  dig: cozy("dig", 6),
  dog: cozy("dog", 5),
  "door-close": cozy("door-close", 3),
  "door-open": cozy("door-open", 3),
  drop: cozy("drop", 3),
  duck: cozy("duck", 11),
  grow: cozy("grow", 3),
  "harvest-pop": cozy("harvest-pop", 5),
  hen: cozy("hen", 12),
  hog: cozy("hog", 12),
  horse: cozy("horse", 3),
  "item-collect": cozy("item-collect", 6),
  "line-out": cozy("line-out", 1, "wav"),
  paper: cozy("paper", 3),
  pat: cozy("pat", 6),
  "pat-row": cozy("pat-row", 3),
  "pick-note": cozy("pick-note", 1),
  "pick-up": cozy("pick-up", 3),
  "place-dirt": cozy("place-dirt", 3),
  "place-stone": cozy("place-stone", 3),
  "place-water": cozy("place-water", 3),
  "place-wood": cozy("place-wood", 3),
  pour: cozy("pour", 3),
  "reel-fast": cozy("reel-fast", 1, "wav"),
  "reel-slow": cozy("reel-slow", 1, "wav"),
  "rifle-bolt": cozy("rifle-bolt", 1),
  "rifle-echo": cozy("rifle-echo", 1),
  "rifle-shot": cozy("rifle-shot", 1),
  rooster: cozy("rooster", 4),
  rustle: cozy("rustle", 5),
  sauce: cozy("sauce", 2),
  scoop: cozy("scoop", 3),
  // The stored animal id is `pig`, but it is a sheep.
  pig: cozy("sheep", 8),
  sip: cozy("sip", 3),
  sizzle: cozy("sizzle", 1),
  snort: cozy("snort", 2),
  spray: cozy("spray", 2),
  "step-dirt": cozy("step-dirt", 5),
  "step-grass": cozy("step-grass", 5),
  "step-stone": cozy("step-stone", 5),
  "step-wood": cozy("step-wood", 5),
  "stone-break": cozy("stone-break", 3),
  "stone-hit": cozy("stone-hit", 3),
  swallow: cozy("swallow", 3),
  swing: cozy("swing", 10),
  tick: cozy("tick", 3),
  till: cozy("till", 5),
  timber: cozy("timber", 3),
  "tree-fell": cozy("tree-fell", 3),
  tug: cozy("tug", 1),
  underwater: cozy("underwater", 1, "wav"),
  "windmill-creak": cozy("windmill", 1),
  "gate-creak": cozy("door-open", 3),
} as const;

/** Loaded when a hunt starts, not with the farm. */
const RIFLE_SAMPLES = ["rifle-shot", "rifle-echo", "rifle-bolt"] as const;

type SampleName = keyof typeof SAMPLE_FILES;

/** Background life, loaded shortly before it is first heard. */
const LATER_SAMPLES: readonly SampleName[] = ["windmill-creak", "gate-creak", "hen", "pig", "cattle", "horse", "bee", ...RIFLE_SAMPLES];

const FARM_SAMPLES = (Object.keys(SAMPLE_FILES) as SampleName[]).filter((name) => !LATER_SAMPLES.includes(name));

const FARM_SAMPLE_PREFETCH_MS = 2500;

const TICK_MS = 250;
const SAME_SOUND_GAP_S = 0.045;

const UNLOCK_EVENTS = ["pointerdown", "touchend", "keydown"] as const;
const LOOKAHEAD_S = 0.6;

const SAMPLE_PREFETCH_S = 5;

interface ScheduledCue {
  cue: AmbienceCue;
  nextAt: number;
}

interface ScheduledAnimal {
  kind: "hen" | "pig" | "cattle";
  timing: { minGapMs: number; maxGapMs: number; gain: number };
  nextAt: number;
}

class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private cueBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private sfxMuted = false;
  private buffers = new Map<SampleName, AudioBuffer[]>();
  private lastTake = new Map<SampleName, AudioBuffer>();
  /** Samples already fetched or in flight, so `ensureSample` is idempotent. */
  private requested = new Set<SampleName>();
  private timer: ReturnType<typeof setInterval> | null = null;

  private cues: ScheduledCue[] = [];
  private livestock: ScheduledAnimal[] = [];

  private tod: AmbienceTimeOfDay = "day";
  private room: SoundRoom = "outdoors";
  private rainy: Falling = false;
  private season = 0;
  private lastPlayed = new Map<string, number>();
  private herd: Partial<Record<SampleName, number>> = {};
  private muted = false;
  private running = false;

  /** iOS parks the audio context whenever the app goes to the background, and only a gesture can resume it. */
  private readonly unlock = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "running") return;
    void ctx.resume().catch(() => {});
    // iOS only counts the context as unlocked once something plays inside the gesture.
    const blip = ctx.createBufferSource();
    blip.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    blip.connect(ctx.destination);
    blip.start();
  };

  async start(): Promise<void> {
    if (this.running || typeof window === "undefined") return;
    this.running = true;
    respectSilentSwitch();

    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      this.running = false;
      return;
    }

    const ctx = new Ctor();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 1;
    master.connect(ctx.destination);
    this.master = master;

    this.cueBus = ctx.createGain();
    this.cueBus.gain.value = 0.85;
    this.cueBus.connect(master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxMuted ? 0 : 1;
    this.sfxBus.connect(ctx.destination);

    this.applyPlan();

    this.timer = setInterval(() => this.tick(), TICK_MS);
    for (const type of UNLOCK_EVENTS) window.addEventListener(type, this.unlock, { capture: true, passive: true });
    window.setTimeout(() => {
      if (this.ctx !== ctx) return;
      for (const name of FARM_SAMPLES) this.ensureSample(name);
    }, FARM_SAMPLE_PREFETCH_MS);
    // Safari can hand back a suspended context even inside a gesture; resuming a running one is a no-op.
    await ctx.resume().catch(() => {});
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    for (const type of UNLOCK_EVENTS) window.removeEventListener(type, this.unlock, { capture: true });
    this.timer = null;
    this.cues = [];
    this.livestock = [];
    this.buffers.clear();
    this.lastTake.clear();
    this.requested.clear();
    // A new context starts its clock again from nought.
    this.lastPlayed.clear();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.master = null;
    this.running = false;
  }

  setMuted(muted: boolean): void {
    // The audio clock still advances while muted. Start new intervals instead of replaying overdue sounds.
    if (this.muted && !muted && this.ctx) {
      this.scheduleCues(this.ctx.currentTime);
      this.applyLivestock();
    }
    this.muted = muted;
    if (!this.ctx || !this.master) return;
    this.master.gain.linearRampToValueAtTime(muted ? 0.0001 : 1, this.ctx.currentTime + 0.4);
  }

  setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    if (this.sfxBus) this.sfxBus.gain.value = muted ? 0 : 1;
  }

  playAnimal(kind: "hen" | "pig" | "cattle", gain = 0.7): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    const buffer = this.nextTake(kind);
    if (!ctx || !bus || !buffer || this.sfxMuted || ctx.state !== "running") return;
    noteSound();
    const level = ctx.createGain();
    level.gain.value = gain;
    level.connect(bus);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.94 + Math.random() * 0.12;
    source.connect(level);
    source.start(ctx.currentTime + 0.005);
    source.onended = () => level.disconnect();
  }

  playFarmSample(name: SampleName, gain = 1, spread = 0.06, rate = 1): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.sfxMuted || ctx.state !== "running") return;
    const buffer = this.nextTake(name);
    if (!buffer) {
      this.ensureSample(name);
      return;
    }
    // Footsteps are not an answer to a tap, and two people can land one at once.
    if (!name.startsWith("step-")) {
      if (!this.takeTurn(name, ctx.currentTime)) return;
      noteSound();
    }
    const level = ctx.createGain();
    level.gain.value = gain;
    level.connect(bus);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * (1 - spread / 2 + Math.random() * spread);
    source.connect(level);
    source.start(ctx.currentTime + 0.005);
    source.onended = () => level.disconnect();
  }

  /** Any recording of a sound but the one heard last. */
  private nextTake(name: SampleName): AudioBuffer | undefined {
    const takes = this.buffers.get(name) ?? [];
    const fresh = takes.length > 1 ? takes.filter((take) => take !== this.lastTake.get(name)) : takes;
    const take = fresh[Math.floor(Math.random() * fresh.length)];
    if (take) this.lastTake.set(name, take);
    return take;
  }

  /** The same sound asked for again within a few frames only doubles its loudness, so the second is dropped. */
  private takeTurn(name: string, now: number): boolean {
    if (now - (this.lastPlayed.get(name) ?? -1) < SAME_SOUND_GAP_S) return false;
    this.lastPlayed.set(name, now);
    return true;
  }

  /** Fetched ahead of a moment that cannot wait for them. */
  loadRifle(): void {
    for (const name of RIFLE_SAMPLES) this.ensureSample(name);
  }

  startLoop(name: SampleName, gain: number, rate: number): FarmLoop | null {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.sfxMuted || ctx.state !== "running") return null;
    const buffer = this.nextTake(name);
    if (!buffer) {
      this.ensureSample(name);
      return null;
    }
    noteSound();
    const level = ctx.createGain();
    level.gain.value = 0;
    level.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.04);
    level.connect(bus);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(level);
    // Started at a random point so two reels in a row never begin on the same click.
    source.start(ctx.currentTime + 0.005, Math.random() * buffer.duration);
    let stopped = false;
    return {
      set(nextGain: number, nextRate: number) {
        if (stopped) return;
        const at = ctx.currentTime;
        level.gain.setTargetAtTime(nextGain, at, 0.03);
        source.playbackRate.setTargetAtTime(nextRate, at, 0.05);
      },
      stop(fadeS = 0.06) {
        if (stopped) return;
        stopped = true;
        const at = ctx.currentTime;
        level.gain.cancelScheduledValues(at);
        level.gain.setValueAtTime(level.gain.value, at);
        level.gain.linearRampToValueAtTime(0, at + fadeS);
        source.stop(at + fadeS + 0.02);
        source.onended = () => level.disconnect();
      },
    };
  }

  setAwake(awake: boolean): void {
    if (!this.ctx) return;
    if (awake) void this.ctx.resume().catch(() => {});
    else void this.ctx.suspend().catch(() => {});
  }

  setPlace(tod: AmbienceTimeOfDay): void {
    if (tod === this.tod) return;
    this.tod = tod;
    this.applyPlan();
  }

  setRoom(room: SoundRoom): void {
    if (room === this.room) return;
    this.room = room;
    this.applyPlan();
  }

  setRain(rainy: Falling, season = this.season): void {
    if (rainy === this.rainy && season === this.season) return;
    this.rainy = rainy;
    this.season = season;
    this.applyPlan();
  }

  setHerd(herd: Partial<Record<SampleName, number>>): void {
    const same =
      herd.hen === this.herd.hen && herd.pig === this.herd.pig && herd.cattle === this.herd.cattle;
    if (same) return;
    this.herd = herd;
    this.applyLivestock();
  }

  private applyPlan(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.scheduleCues(ctx.currentTime);
    this.applyLivestock();
  }

  private scheduleCues(now: number): void {
    this.cues = roomCues(this.room, this.tod, this.rainy, this.season).map((cue) => ({
      cue,
      nextAt: now + rollGapMs(cue, Math.random) / 1000,
    }));
  }

  private applyLivestock(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.livestock = [];
    if (!roomHearsLivestock(this.room)) return;
    for (const kind of ["hen", "pig", "cattle"] as const) {
      const timing = livestockCue(this.herd[kind] ?? 0, this.tod);
      if (!timing) continue;
      this.livestock.push({ kind, timing, nextAt: now + rollGapMs(timing, Math.random) / 1000 });
      this.ensureSample(kind);
    }
  }

  private tick(): void {
    const ctx = this.ctx;
    const bus = this.cueBus;
    if (!ctx || !bus || this.muted || ctx.state !== "running") return;
    const horizon = ctx.currentTime + LOOKAHEAD_S;
    const prefetchHorizon = ctx.currentTime + SAMPLE_PREFETCH_S;

    for (const entry of this.cues) {
      if (entry.nextAt <= prefetchHorizon) this.ensureSample(entry.cue.cue);
      if (entry.nextAt > horizon) continue;
      this.playSample(entry.cue.cue, Math.max(entry.nextAt, ctx.currentTime), entry.cue.gain);
      entry.nextAt = entry.nextAt + rollGapMs(entry.cue, Math.random) / 1000;
    }

    for (const animal of this.livestock) {
      if (animal.nextAt > horizon) continue;
      this.playSample(animal.kind, Math.max(animal.nextAt, ctx.currentTime), animal.timing.gain);
      animal.nextAt += rollGapMs(animal.timing, Math.random) / 1000;
    }
  }

  private voiceChain(ctx: AudioContext, gain: number, distance: number): GainNode {
    const level = ctx.createGain();
    level.gain.value = gain;

    const air = ctx.createBiquadFilter();
    air.type = "lowpass";
    air.frequency.value = 16000 - distance * 12000;

    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() * 2 - 1) * 0.7;

    level.connect(air).connect(pan).connect(this.cueBus!);
    return level;
  }

  private playSample(name: SampleName, at: number, gain: number): void {
    const ctx = this.ctx;
    const buffer = this.nextTake(name);
    if (!ctx || !buffer) return;
    const distance = Math.random() * 0.6;
    const chain = this.voiceChain(ctx, gain * (1 - distance * 0.55), distance);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.92 + Math.random() * 0.16;
    source.connect(chain);
    source.start(at);
    source.onended = () => chain.disconnect();
  }

  private ensureSample(name: SampleName): void {
    const ctx = this.ctx;
    if (!ctx || this.requested.has(name)) return;
    this.requested.add(name);
    for (const file of SAMPLE_FILES[name]) void this.loadTake(ctx, name, file);
  }

  private async loadTake(ctx: AudioContext, name: SampleName, file: string): Promise<void> {
    try {
      const response = await fetch(file);
      if (!response.ok) return;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (this.ctx !== ctx) return;
      this.buffers.set(name, [...(this.buffers.get(name) ?? []), buffer]);
    } catch {
      // A missing sample should not interrupt the other cues.
    }
  }
}

const ambience = new Ambience();

/** Starts the soundscape. Must be called from a user gesture (the tap-to-play splash). */
export function startAmbience(): void {
  void ambience.start();
}

export function stopAmbience(): void {
  ambience.stop();
}

export function setAmbiencePlace(tod: AmbienceTimeOfDay): void {
  ambience.setPlace(tod);
}

export function setAmbienceHerd(herd: { hen?: number; pig?: number; cattle?: number }): void {
  ambience.setHerd(herd);
}

/** What is falling outside, if anything (`true` or "rain", "storm" or "snow"), and the season when it is known,
 *  0 for spring to 3 for winter. */
export function setAmbienceRain(rainy: Falling, season?: number): void {
  ambience.setRain(rainy, season);
}

export function setAmbienceRoom(room: SoundRoom): void {
  ambience.setRoom(room);
}

export function setAmbienceMuted(muted: boolean): void {
  ambience.setMuted(muted);
}

export function setAmbienceAwake(awake: boolean): void {
  ambience.setAwake(awake);
}

export function setFarmSfxMuted(muted: boolean): void {
  ambience.setSfxMuted(muted);
}

export function playFarmSample(name: SampleName, gain?: number, spread?: number, rate?: number): void {
  ambience.playFarmSample(name, gain, spread, rate);
}

export function loadRifleSamples(): void {
  ambience.loadRifle();
}

export function playFarmAnimal(kind: "hen" | "pig" | "cattle", gain?: number): void {
  ambience.playAnimal(kind, gain);
}

export interface FarmLoop {
  set(gain: number, rate: number): void;
  stop(fadeS?: number): void;
}

export function startFarmLoop(name: SampleName, gain: number, rate: number): FarmLoop | null {
  return ambience.startLoop(name, gain, rate);
}
