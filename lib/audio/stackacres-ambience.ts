import {
  livestockCue,
  rollGapMs,
  roomCues,
  roomHearsLivestock,
  roomMix,
  roomRiverGain,
  type AmbienceBed,
  type AmbienceCue,
  type AmbienceCueName,
  type AmbienceTimeOfDay,
  type SoundRoom,
  type Falling,
} from "@/lib/stackacres/ambience-plan";
import { RandomWalk, noiseSource, playVoice, type SynthVoice } from "./synth-voices";
import { respectSilentSwitch } from "./audio-session";

const SAMPLE_FILES = {
  "windmill-creak": "/audio/stackacres/sfx/windmill-creak.mp3",
  "gate-creak": "/audio/stackacres/sfx/gate-creak.mp3",
  hen: "/audio/stackacres/sfx/hen-cluck.mp3",
  "hen-fuss": "/audio/stackacres/sfx/hen-fuss.mp3",
  pig: "/audio/stackacres/sfx/sheep-bleat.mp3",
  cattle: "/audio/stackacres/sfx/cow-moo-near.mp3",
  "hoe-crunch": "/audio/stackacres/sfx/hoe-crunch.mp3",
  "axe-chop": "/audio/stackacres/sfx/axe-chop.mp3",
  "pick-crack": "/audio/stackacres/sfx/pick-crack.mp3",
  "pieces-gather": "/audio/stackacres/sfx/pieces-gather.mp3",
  "seed-pat": "/audio/stackacres/sfx/seed-pat.mp3",
  "water-splash": "/audio/stackacres/sfx/water-splash.mp3",
  whoosh: "/audio/stackacres/sfx/whoosh.mp3",
  "crate-drop": "/audio/stackacres/sfx/crate-drop.mp3",
  "coins-small": "/audio/stackacres/sfx/coins-small.mp3",
  "refuse-blip": "/audio/stackacres/sfx/refuse-blip.mp3",
  "glass-ping": "/audio/stackacres/sfx/glass-ping.mp3",
  "step-grass-1": "/audio/stackacres/sfx/step-grass-1.mp3",
  "step-grass-2": "/audio/stackacres/sfx/step-grass-2.mp3",
  "step-grass-3": "/audio/stackacres/sfx/step-grass-3.mp3",
  "step-grass-4": "/audio/stackacres/sfx/step-grass-4.mp3",
  "step-grass-5": "/audio/stackacres/sfx/step-grass-5.mp3",
  "step-grass-6": "/audio/stackacres/sfx/step-grass-6.mp3",
  "step-dirt-1": "/audio/stackacres/sfx/step-dirt-1.mp3",
  "step-dirt-2": "/audio/stackacres/sfx/step-dirt-2.mp3",
  "step-dirt-3": "/audio/stackacres/sfx/step-dirt-3.mp3",
  "step-dirt-4": "/audio/stackacres/sfx/step-dirt-4.mp3",
  "step-dirt-5": "/audio/stackacres/sfx/step-dirt-5.mp3",
  "step-dirt-6": "/audio/stackacres/sfx/step-dirt-6.mp3",
  "step-stone-1": "/audio/stackacres/sfx/step-stone-1.mp3",
  "step-stone-2": "/audio/stackacres/sfx/step-stone-2.mp3",
  "step-stone-3": "/audio/stackacres/sfx/step-stone-3.mp3",
  "step-stone-4": "/audio/stackacres/sfx/step-stone-4.mp3",
  "step-stone-5": "/audio/stackacres/sfx/step-stone-5.mp3",
  "step-stone-6": "/audio/stackacres/sfx/step-stone-6.mp3",
  "step-wood-1": "/audio/stackacres/sfx/step-wood-1.mp3",
  "step-wood-2": "/audio/stackacres/sfx/step-wood-2.mp3",
  "step-wood-3": "/audio/stackacres/sfx/step-wood-3.mp3",
  "step-wood-4": "/audio/stackacres/sfx/step-wood-4.mp3",
  "step-wood-5": "/audio/stackacres/sfx/step-wood-5.mp3",
  "step-wood-6": "/audio/stackacres/sfx/step-wood-6.mp3",
  "door-open": "/audio/stackacres/sfx/door-open.mp3",
  "page-turn": "/audio/stackacres/sfx/page-turn.mp3",
  "map-rustle": "/audio/stackacres/sfx/map-rustle.mp3",
  "leaf-rustle": "/audio/stackacres/sfx/leaf-rustle.mp3",
  "berry-pop": "/audio/stackacres/sfx/berry-pop.mp3",
  "reel-slow": "/audio/stackacres/sfx/reel-slow.wav",
  "reel-fast": "/audio/stackacres/sfx/reel-fast.wav",
  "line-out": "/audio/stackacres/sfx/line-out.wav",
  // Synthesized by art/stackacres-td/audio/underwater.py.
  underwater: "/audio/stackacres/sfx/underwater.wav",
  "rod-swish": "/audio/stackacres/sfx/rod-swish.mp3",
  // The hunting rifle, from StackDead's recordings (public/stackdead/audio/CREDITS.md).
  "rifle-shot": "/stackdead/audio/shot-shotgun-1.wav",
  "rifle-echo": "/stackdead/audio/tail-shotgun.wav",
  "rifle-bolt": "/stackdead/audio/shotgun-rack.wav",
} as const;

/** Loaded when a hunt starts, not with the farm. */
const RIFLE_SAMPLES = ["rifle-shot", "rifle-echo", "rifle-bolt"] as const;

type SampleName = keyof typeof SAMPLE_FILES;

const CUE_AND_ANIMAL_SAMPLES = ["windmill-creak", "gate-creak", "hen", "hen-fuss", "pig", "cattle"] as const;

type FarmSample = Exclude<SampleName, (typeof CUE_AND_ANIMAL_SAMPLES)[number]>;

const FARM_SAMPLES = (Object.keys(SAMPLE_FILES) as SampleName[]).filter(
  (name): name is FarmSample => !([...CUE_AND_ANIMAL_SAMPLES, ...RIFLE_SAMPLES] as readonly string[]).includes(name),
);

const FARM_SAMPLE_PREFETCH_MS = 2500;


function isSample(cue: AmbienceCueName): cue is AmbienceCueName & SampleName {
  return cue === "windmill-creak" || cue === "gate-creak";
}

const TICK_MS = 250;
const SAME_SOUND_GAP_S = 0.045;

const UNLOCK_EVENTS = ["pointerdown", "touchend", "keydown"] as const;
function rampTo(param: AudioParam, value: number, now: number, seconds: number): void {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

/** Seconds the outdoor sounds take to fade out at a door, and back in. */
const ROOM_FADE_S = 1.2;
const LOOKAHEAD_S = 0.6;

const SAMPLE_PREFETCH_S = 5;

interface Bed {
  gain: GainNode;
  walks: RandomWalk[];
  sources: AudioBufferSourceNode[];
}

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
  private bedBus: GainNode | null = null;
  private cueBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private sfxMuted = false;
  private beds = new Map<AmbienceBed, Bed>();
  private riverBed: Bed | null = null;
  private buffers = new Map<SampleName, AudioBuffer>();
  /** Samples already fetched or in flight, so `ensureSample` is idempotent. */
  private requested = new Set<SampleName>();
  private timer: ReturnType<typeof setInterval> | null = null;

  private cues: ScheduledCue[] = [];
  private livestock: ScheduledAnimal[] = [];

  private tod: AmbienceTimeOfDay = "day";
  private room: SoundRoom = "outdoors";
  private riverUnlocked = false;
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

    this.bedBus = ctx.createGain();
    this.bedBus.gain.value = 0.5;
    this.bedBus.connect(master);

    this.cueBus = ctx.createGain();
    this.cueBus.gain.value = 0.85;
    this.cueBus.connect(master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxMuted ? 0 : 1;
    this.sfxBus.connect(ctx.destination);

    this.buildBeds();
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
    for (const bed of this.beds.values()) this.teardownBed(bed);
    if (this.riverBed) this.teardownBed(this.riverBed);
    this.beds.clear();
    this.riverBed = null;
    this.cues = [];
    this.livestock = [];
    this.buffers.clear();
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

  playAction(voice: SynthVoice, gain = 1): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.sfxMuted || ctx.state !== "running" || !this.takeTurn(voice, ctx.currentTime)) return;
    const level = ctx.createGain();
    level.gain.value = gain;
    level.connect(bus);
    const at = ctx.currentTime + 0.005;
    const stopAt = playVoice(ctx, level, voice, at);
    setTimeout(() => level.disconnect(), Math.max(0, (stopAt - ctx.currentTime) * 1000) + 250);
  }

  playAnimal(kind: "hen" | "pig" | "cattle", gain = 0.7): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    const buffer = this.buffers.get(kind);
    if (!ctx || !bus || !buffer || this.sfxMuted || ctx.state !== "running") return;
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

  playFarmSample(name: FarmSample, gain = 1, spread = 0.06): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.sfxMuted || ctx.state !== "running") return;
    const buffer = this.buffers.get(name);
    if (!buffer) {
      this.ensureSample(name);
      return;
    }
    if (!this.takeTurn(name, ctx.currentTime)) return;
    const level = ctx.createGain();
    level.gain.value = gain;
    level.connect(bus);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 1 - spread / 2 + Math.random() * spread;
    source.connect(level);
    source.start(ctx.currentTime + 0.005);
    source.onended = () => level.disconnect();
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

  startLoop(name: FarmSample, gain: number, rate: number): FarmLoop | null {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.sfxMuted || ctx.state !== "running") return null;
    const buffer = this.buffers.get(name);
    if (!buffer) {
      this.ensureSample(name);
      return null;
    }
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

  startTone(gain: number, hz: number): FarmTone | null {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.sfxMuted || ctx.state !== "running") return null;
    const level = ctx.createGain();
    level.gain.value = 0;
    level.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.05);
    level.connect(bus);
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = hz;
    osc.connect(level);
    osc.start();
    let stopped = false;
    return {
      pitch(next: number) {
        if (!stopped) osc.frequency.setTargetAtTime(next, ctx.currentTime, 0.015);
      },
      stop() {
        if (stopped) return;
        stopped = true;
        const at = ctx.currentTime;
        level.gain.cancelScheduledValues(at);
        level.gain.setValueAtTime(level.gain.value, at);
        level.gain.linearRampToValueAtTime(0, at + 0.05);
        osc.stop(at + 0.07);
        osc.onended = () => level.disconnect();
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
    this.applyPlan(ROOM_FADE_S);
    const ctx = this.ctx;
    if (ctx && this.riverBed) rampTo(this.riverBed.gain.gain, roomRiverGain(room, this.riverUnlocked), ctx.currentTime, ROOM_FADE_S);
  }

  setRain(rainy: Falling, season = this.season): void {
    if (rainy === this.rainy && season === this.season) return;
    this.rainy = rainy;
    this.season = season;
    this.applyPlan();
  }

  setRiverUnlocked(unlocked: boolean): void {
    if (unlocked === this.riverUnlocked) return;
    this.riverUnlocked = unlocked;
    const ctx = this.ctx;
    if (!ctx || !this.riverBed) return;
    rampTo(this.riverBed.gain.gain, roomRiverGain(this.room, unlocked), ctx.currentTime, 8);
  }

  setHerd(herd: Partial<Record<SampleName, number>>): void {
    const same =
      herd.hen === this.herd.hen && herd.pig === this.herd.pig && herd.cattle === this.herd.cattle;
    if (same) return;
    this.herd = herd;
    this.applyLivestock();
  }

  private buildBeds(): void {
    const ctx = this.ctx;
    const bus = this.bedBus;
    if (!ctx || !bus) return;

    this.beds.set("grass", this.bed(ctx, bus, (out) => {
      const source = noiseSource(ctx);
      const high = ctx.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 1400;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 0.9;
      band.frequency.value = 3000;
      const gust = ctx.createGain();
      gust.gain.value = 0.3;
      source.connect(high).connect(band).connect(gust).connect(out);
      return { sources: [source], walks: [] };
    }));

    this.beds.set("water", this.bed(ctx, bus, (out) => {
      const source = noiseSource(ctx);
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 1.8;
      band.frequency.value = 750;
      const level = ctx.createGain();
      level.gain.value = 0.5;
      source.connect(band).connect(level).connect(out);
      return {
        sources: [source],
        walks: [
          new RandomWalk(band.frequency, 520, 1150, 1700, ctx),
          new RandomWalk(level.gain, 0.3, 0.8, 2100, ctx),
        ],
      };
    }));

    this.beds.set("insects", this.bed(ctx, bus, (out) => {
      const source = noiseSource(ctx);
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 9;
      band.frequency.value = 4300;
      const level = ctx.createGain();
      level.gain.value = 0.22;
      source.connect(band).connect(level).connect(out);
      return {
        sources: [source],
        walks: [
          new RandomWalk(band.frequency, 3600, 5400, 3000, ctx),
          new RandomWalk(level.gain, 0.08, 0.3, 2400, ctx),
        ],
      };
    }));

    this.riverBed = this.bed(ctx, bus, (out) => {
      const source = noiseSource(ctx);
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 2.4;
      band.frequency.value = 1050;
      const level = ctx.createGain();
      level.gain.value = 0.5;
      source.connect(band).connect(level).connect(out);
      return {
        sources: [source],
        walks: [
          new RandomWalk(band.frequency, 780, 1500, 650, ctx),
          new RandomWalk(level.gain, 0.28, 0.65, 900, ctx),
        ],
      };
    });
  }

  private teardownBed(bed: Bed): void {
    for (const walk of bed.walks) walk.stop();
    for (const source of bed.sources) {
      try {
        source.stop();
      } catch {
        // Already stopped: tearing down twice is not an error worth raising.
      }
    }
  }

  private bed(
    ctx: AudioContext,
    bus: GainNode,
    build: (out: GainNode) => { sources: AudioBufferSourceNode[]; walks: RandomWalk[] },
  ): Bed {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(bus);
    const { sources, walks } = build(gain);
    for (const walk of walks) walk.start();
    return { gain, sources, walks };
  }

  private applyPlan(fadeS = 4): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const mix = roomMix(this.room, this.tod, this.rainy, this.season);
    for (const [name, bed] of this.beds) {
      // Four seconds by default: the day/night handover is gradual on purpose, never a
      // cut between rooms. Going through a door is quicker.
      rampTo(bed.gain.gain, mix[name], ctx.currentTime, fadeS);
    }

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
      if (kind === "hen") this.ensureSample("hen-fuss");
    }
  }

  private tick(): void {
    const ctx = this.ctx;
    const bus = this.cueBus;
    if (!ctx || !bus || this.muted || ctx.state !== "running") return;
    const horizon = ctx.currentTime + LOOKAHEAD_S;
    const prefetchHorizon = ctx.currentTime + SAMPLE_PREFETCH_S;

    for (const entry of this.cues) {
      if (isSample(entry.cue.cue) && entry.nextAt <= prefetchHorizon) {
        this.ensureSample(entry.cue.cue);
      }
      if (entry.nextAt > horizon) continue;
      this.fire(entry.cue.cue, Math.max(entry.nextAt, ctx.currentTime), entry.cue.gain);
      entry.nextAt = entry.nextAt + rollGapMs(entry.cue, Math.random) / 1000;
    }

    for (const animal of this.livestock) {
      if (animal.nextAt > horizon) continue;
      const sample: SampleName =
        animal.kind === "hen" && Math.random() < 0.22 ? "hen-fuss" : animal.kind;
      this.playSample(sample, Math.max(animal.nextAt, ctx.currentTime), animal.timing.gain);
      animal.nextAt += rollGapMs(animal.timing, Math.random) / 1000;
    }
  }

  private fire(cue: AmbienceCueName, at: number, gain: number): void {
    if (isSample(cue)) this.playSample(cue, at, gain);
    else this.playSynth(cue as SynthVoice, at, gain);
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

  private playSynth(voice: SynthVoice, at: number, gain: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const distance = Math.random() * 0.55;
    const chain = this.voiceChain(ctx, gain * (1 - distance * 0.5), distance);
    const stopAt = playVoice(ctx, chain, voice, at);
    setTimeout(() => chain.disconnect(), Math.max(0, (stopAt - ctx.currentTime) * 1000) + 250);
  }

  private playSample(name: SampleName, at: number, gain: number): void {
    const ctx = this.ctx;
    const buffer = this.buffers.get(name);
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
    void (async () => {
      try {
        const response = await fetch(SAMPLE_FILES[name]);
        if (!response.ok) return;
        const bytes = await response.arrayBuffer();
        const buffer = await ctx.decodeAudioData(bytes);
        if (this.ctx !== ctx) return;
        this.buffers.set(name, buffer);
      } catch {
        // A cue with no buffer simply never sounds; the synthesised bed and
        // the rest of the cues carry the farm without it.
      }
    })();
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

export function setAmbienceRiverUnlocked(unlocked: boolean): void {
  ambience.setRiverUnlocked(unlocked);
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

export function playFarmVoice(voice: SynthVoice, gain?: number): void {
  ambience.playAction(voice, gain);
}

export function playFarmSample(name: FarmSample, gain?: number, spread?: number): void {
  ambience.playFarmSample(name, gain, spread);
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

export interface FarmTone {
  pitch(hz: number): void;
  stop(): void;
}

export function startFarmLoop(name: FarmSample, gain: number, rate: number): FarmLoop | null {
  return ambience.startLoop(name, gain, rate);
}

export function startFarmTone(gain: number, hz: number): FarmTone | null {
  return ambience.startTone(gain, hz);
}
