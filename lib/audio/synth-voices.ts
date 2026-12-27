const noiseCache = new WeakMap<BaseAudioContext, { white: AudioBuffer }>();

function noiseBuffers(ctx: BaseAudioContext) {
  const cached = noiseCache.get(ctx);
  if (cached) return cached;

  const length = Math.floor(ctx.sampleRate * 10);
  const white = ctx.createBuffer(1, length, ctx.sampleRate);
  const w = white.getChannelData(0);

  for (let i = 0; i < length; i++) w[i] = Math.random() * 2 - 1;
  const fade = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    w[i] = w[i] * t + w[length - fade + i] * (1 - t);
  }

  const built = { white };
  noiseCache.set(ctx, built);
  return built;
}

export function noiseSource(ctx: AudioContext): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffers(ctx).white;
  source.loop = true;
  source.start(0, Math.random() * 9);
  return source;
}

export class RandomWalk {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly param: AudioParam,
    private readonly min: number,
    private readonly max: number,
    private readonly stepMs: number,
    private readonly ctx: AudioContext,
  ) {}

  start(): void {
    if (this.timer) return;
    this.step();
    this.timer = setInterval(() => this.step(), this.stepMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private step(): void {
    const target = this.min + Math.random() * (this.max - this.min);
    this.param.linearRampToValueAtTime(target, this.ctx.currentTime + (this.stepMs / 1000) * 1.25);
  }
}

interface Envelope {
  attack: number;
  decay: number;
  peak: number;
}

function envelope(ctx: AudioContext, at: number, env: Envelope): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(env.peak, at + env.attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + env.attack + env.decay);
  return gain;
}

function noiseBurst(
  ctx: AudioContext,
  at: number,
  opts: {
    freq: number;
    q: number;
    env: Envelope;
    sweepTo?: number;
    type?: BiquadFilterType;
  },
): { out: AudioNode; stopAt: number } {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffers(ctx).white;
  source.loop = true;
  source.start(at, Math.random() * 9);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? "bandpass";
  filter.Q.value = opts.q;
  filter.frequency.setValueAtTime(opts.freq, at);
  const life = opts.env.attack + opts.env.decay;
  if (opts.sweepTo) filter.frequency.exponentialRampToValueAtTime(opts.sweepTo, at + life);

  const gain = envelope(ctx, at, opts.env);
  source.connect(filter).connect(gain);
  source.stop(at + life + 0.02);
  return { out: gain, stopAt: at + life };
}

function tone(
  ctx: AudioContext,
  at: number,
  opts: {
    freq: number;
    env: Envelope;
    type?: OscillatorType;
    sweepTo?: number;
    vibrato?: { depth: number; rate: number };
  },
): { out: AudioNode; stopAt: number } {
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? "sine";
  const life = opts.env.attack + opts.env.decay;
  osc.frequency.setValueAtTime(opts.freq, at);
  if (opts.sweepTo) osc.frequency.exponentialRampToValueAtTime(opts.sweepTo, at + life);

  if (opts.vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = opts.vibrato.rate;
    depth.gain.value = opts.vibrato.depth;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(at);
    lfo.stop(at + life + 0.02);
  }

  const gain = envelope(ctx, at, opts.env);
  osc.connect(gain);
  osc.start(at);
  osc.stop(at + life + 0.02);
  return { out: gain, stopAt: at + life };
}

export type SynthVoice =
  | "bird-high"
  | "bird-low"
  | "pigeon-coo"
  | "crow-caw"
  | "owl-hoot"
  | "cricket"
  | "frog"
  | "water-drop"
  | "farm-bell"
  | "straw-rustle"
  | "fridge-hum"
  | "store-chime"
  | "scanner-beep"
  | "sow-seed"
  | "harvest-pour"
  | "feed-scatter"
  | "muck-clear"
  | "buy-latch"
  | "coins-pour"
  | "post-hammer"
  | "travel-steps"
  | "tool-tap"
  | "kitchen-chop"
  | "kitchen-fold"
  | "kitchen-clink"
  | "kitchen-sizzle"
  | "kitchen-bubble"
  | "kitchen-tray"
  | "kitchen-spark"
  | "leaf-snip"
  | "bow-draw"
  | "bow-loose";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const VOICE_TRIM: Record<SynthVoice, number> = {
  "bird-high": 0.68,
  "bird-low": 1.06,
  "pigeon-coo": 0.79,
  "crow-caw": 2.09,
  "owl-hoot": 0.79,
  cricket: 3,
  frog: 1.83,
  "water-drop": 0.76,
  "farm-bell": 0.5,
  "straw-rustle": 2.27,
  "fridge-hum": 0.7,
  "store-chime": 0.38,
  "scanner-beep": 0.4,
  "sow-seed": 5,
  "harvest-pour": 4.8,
  "feed-scatter": 4.2,
  "muck-clear": 5.9,
  "buy-latch": 1.43,
  "coins-pour": 1.45,
  "post-hammer": 0.71,
  "travel-steps": 2.26,
  "tool-tap": 2.63,
  "leaf-snip": 3.4,
  // Estimated beside the other wooden cues, not measured.
  "bow-draw": 2.6,
  "bow-loose": 1.2,
  "kitchen-chop": .75,
  "kitchen-fold": 1,
  "kitchen-clink": 1,
  "kitchen-sizzle": 1.75,
  "kitchen-bubble": 1,
  "kitchen-tray": 1.25,
  "kitchen-spark": 1.32,
};

export function playVoice(
  ctx: AudioContext,
  destination: AudioNode,
  voice: SynthVoice,
  at: number,
): number {
  const parts: { out: AudioNode; stopAt: number }[] = [];

  switch (voice) {
    case "bird-high": {
      const chirps = Math.floor(rand(2, 5));
      let t = at;
      for (let i = 0; i < chirps; i++) {
        const from = rand(2400, 3600);
        parts.push(
          tone(ctx, t, {
            freq: from,
            sweepTo: from * rand(0.72, 1.5),
            env: { attack: 0.008, decay: rand(0.05, 0.11), peak: rand(0.1, 0.2) },
          }),
        );
        t += rand(0.07, 0.16);
      }
      break;
    }
    case "bird-low": {
      const base = rand(1000, 1700);
      parts.push(
        tone(ctx, at, {
          freq: base,
          sweepTo: base * rand(0.85, 1.2),
          vibrato: { depth: rand(30, 90), rate: rand(9, 16) },
          env: { attack: 0.02, decay: rand(0.18, 0.34), peak: 0.12 },
        }),
      );
      break;
    }
    case "pigeon-coo": {
      const base = rand(390, 460);
      parts.push(
        tone(ctx, at, {
          freq: base,
          sweepTo: base * 1.12,
          vibrato: { depth: 6, rate: 5 },
          env: { attack: 0.09, decay: 0.2, peak: 0.16 },
        }),
      );
      parts.push(
        tone(ctx, at + 0.34, {
          freq: base * 0.94,
          sweepTo: base * 0.82,
          vibrato: { depth: 5, rate: 4.5 },
          env: { attack: 0.11, decay: 0.4, peak: 0.13 },
        }),
      );
      break;
    }
    case "crow-caw": {
      const caws = Math.floor(rand(2, 4));
      let t = at;
      for (let i = 0; i < caws; i++) {
        const base = rand(330, 430);
        parts.push(
          tone(ctx, t, {
            freq: base,
            sweepTo: base * 0.78,
            type: "sawtooth",
            env: { attack: 0.012, decay: 0.16, peak: 0.055 },
          }),
        );
        parts.push(noiseBurst(ctx, t, { freq: 1500, q: 1.2, env: { attack: 0.01, decay: 0.15, peak: 0.05 } }));
        t += rand(0.24, 0.38);
      }
      break;
    }
    case "owl-hoot": {
      // A near-pure tone with a dip in it, twice. Almost no harmonics, which
      // is why an owl carries so far and sounds so close at the same time.
      for (let i = 0; i < 2; i++) {
        const base = rand(300, 360);
        parts.push(
          tone(ctx, at + i * 0.62, {
            freq: base,
            sweepTo: base * 0.93,
            vibrato: { depth: 3, rate: 6 },
            env: { attack: 0.07, decay: 0.42, peak: 0.16 },
          }),
        );
      }
      break;
    }
    case "cricket": {
      const pulses = Math.floor(rand(4, 8));
      const spacing = rand(0.02, 0.03);
      const centre = rand(4200, 5200);
      for (let i = 0; i < pulses; i++) {
        parts.push(
          noiseBurst(ctx, at + i * spacing, {
            freq: centre,
            q: 22,
            env: { attack: 0.001, decay: 0.011, peak: 0.34 },
          }),
        );
      }
      break;
    }
    case "frog": {
      const base = rand(78, 104);
      parts.push(
        tone(ctx, at, {
          freq: base,
          sweepTo: base * 1.08,
          type: "sawtooth",
          env: { attack: 0.02, decay: 0.22, peak: 0.09 },
        }),
      );
      parts.push(noiseBurst(ctx, at, { freq: 620, q: 6, env: { attack: 0.02, decay: 0.2, peak: 0.06 } }));
      break;
    }
    case "water-drop": {
      const from = rand(520, 780);
      parts.push(
        tone(ctx, at, {
          freq: from,
          sweepTo: from * rand(1.8, 2.6),
          env: { attack: 0.003, decay: rand(0.05, 0.1), peak: 0.16 },
        }),
      );
      parts.push(noiseBurst(ctx, at, { freq: 2400, q: 2, env: { attack: 0.001, decay: 0.014, peak: 0.05 } }));
      break;
    }
    case "farm-bell": {
      const base = rand(560, 660);
      const ratios = [1, 2.01, 2.98, 4.12, 5.43];
      ratios.forEach((ratio, i) => {
        parts.push(
          tone(ctx, at, {
            freq: base * ratio,
            env: { attack: 0.002, decay: 2.4 / (1 + i * 0.85), peak: 0.13 / (1 + i * 1.1) },
          }),
        );
      });
      parts.push(noiseBurst(ctx, at, { freq: 3000, q: 1, env: { attack: 0.001, decay: 0.03, peak: 0.06 } }));
      break;
    }
    case "fridge-hum": {
      // A compressor cycling: a mains hum (120Hz and its harmonics) that swells in over a couple of seconds
      // and fades away, like the fridges in a shop switching on and off.
      const base = rand(112, 124);
      [1, 2, 3].forEach((n, i) => {
        parts.push(tone(ctx, at, { freq: base * n, env: { attack: 1.8, decay: 3.4, peak: 0.09 / (1 + i * 0.9) } }));
      });
      break;
    }
    case "bow-draw": {
      // Wood taking the strain: small dry creaks, closer together and higher as it comes back.
      for (let i = 0; i < 7; i++) {
        parts.push(noiseBurst(ctx, at + 0.62 * (1 - (1 - i / 7) ** 1.6), { freq: 520 + i * 85, q: 9, env: { attack: 0.004, decay: 0.07, peak: 0.12 + i * 0.012 } }));
      }
      break;
    }
    case "bow-loose": {
      // The string snapping forward and humming, and the arrow going away.
      parts.push(tone(ctx, at, { freq: 196, env: { attack: 0.002, decay: 0.26, peak: 0.24 }, type: "triangle" }));
      parts.push(tone(ctx, at, { freq: 393, env: { attack: 0.002, decay: 0.12, peak: 0.1 } }));
      parts.push(noiseBurst(ctx, at, { freq: 2600, q: 1.1, sweepTo: 700, env: { attack: 0.004, decay: 0.24, peak: 0.16 } }));
      break;
    }
    case "store-chime": {
      [[659, 0], [523, 0.5]].forEach(([freq, delay]) => {
        parts.push(tone(ctx, at + delay, { freq, env: { attack: 0.004, decay: 1.1, peak: 0.2 } }));
        parts.push(tone(ctx, at + delay, { freq: freq * 2, env: { attack: 0.004, decay: 0.5, peak: 0.06 } }));
      });
      break;
    }
    case "scanner-beep": {
      parts.push(tone(ctx, at, { freq: rand(2300, 2700), env: { attack: 0.003, decay: 0.09, peak: 0.2 } }));
      break;
    }
    case "straw-rustle": {
      const bursts = Math.floor(rand(3, 6));
      for (let i = 0; i < bursts; i++) {
        parts.push(
          noiseBurst(ctx, at + rand(0, 0.3), {
            freq: rand(1800, 4200),
            q: rand(1.4, 3),
            env: { attack: rand(0.01, 0.04), decay: rand(0.08, 0.22), peak: rand(0.05, 0.12) },
          }),
        );
      }
      break;
    }

    case "sow-seed":
    case "feed-scatter": {
      // Granular: many tiny grains, not one patter sample. Seed is the wider
      // and longer of the two because it is thrown further.
      const wide = voice === "feed-scatter";
      const grains = wide ? Math.floor(rand(22, 32)) : Math.floor(rand(14, 22));
      const span = wide ? 0.42 : 0.26;
      for (let i = 0; i < grains; i++) {
        parts.push(
          noiseBurst(ctx, at + Math.random() * span, {
            freq: rand(2200, 5200),
            q: rand(3, 9),
            env: { attack: 0.001, decay: rand(0.008, 0.026), peak: rand(0.06, 0.16) },
          }),
        );
      }
      break;
    }
    case "harvest-pour": {
      const grains = 46;
      for (let i = 0; i < grains; i++) {
        const t = (i / grains) ** 0.8;
        parts.push(
          noiseBurst(ctx, at + t * 0.55 + rand(0, 0.02), {
            freq: rand(1400, 4600) * (1 - t * 0.42),
            q: rand(2, 6),
            env: { attack: 0.001, decay: rand(0.01, 0.03), peak: rand(0.07, 0.15) * (1 - t * 0.4) },
          }),
        );
      }
      break;
    }
    case "muck-clear": {
      parts.push(
        noiseBurst(ctx, at, {
          freq: 300,
          sweepTo: 900,
          q: 1.6,
          env: { attack: 0.08, decay: 0.34, peak: 0.16 },
        }),
      );
      parts.push(
        noiseBurst(ctx, at + 0.02, {
          freq: 160,
          q: 0.9,
          type: "lowpass",
          env: { attack: 0.05, decay: 0.3, peak: 0.12 },
        }),
      );
      break;
    }
    case "buy-latch": {
      parts.push(noiseBurst(ctx, at, { freq: 2600, q: 1.4, env: { attack: 0.0008, decay: 0.016, peak: 0.2 } }));
      parts.push(tone(ctx, at + 0.004, { freq: 940, env: { attack: 0.002, decay: 0.06, peak: 0.11 } }));
      parts.push(tone(ctx, at + 0.004, { freq: 1580, env: { attack: 0.002, decay: 0.035, peak: 0.05 } }));
      break;
    }
    case "coins-pour": {
      const coins = Math.floor(rand(9, 15));
      for (let i = 0; i < coins; i++) {
        const t = at + Math.random() * 0.46;
        const base = rand(2100, 4200);
        parts.push(tone(ctx, t, { freq: base, env: { attack: 0.001, decay: rand(0.06, 0.16), peak: 0.075 } }));
        parts.push(tone(ctx, t, { freq: base * 1.71, env: { attack: 0.001, decay: rand(0.03, 0.09), peak: 0.04 } }));
      }
      break;
    }
    case "post-hammer": {
      parts.push(tone(ctx, at, { freq: 140, sweepTo: 108, env: { attack: 0.001, decay: 0.22, peak: 0.28 } }));
      parts.push(noiseBurst(ctx, at, { freq: 1600, q: 1, env: { attack: 0.0008, decay: 0.035, peak: 0.18 } }));
      break;
    }
    case "travel-steps": {
      let t = at;
      for (let i = 0; i < 4; i++) {
        parts.push(
          noiseBurst(ctx, t, {
            freq: rand(700, 1300),
            sweepTo: rand(300, 500),
            q: 1.1,
            env: { attack: 0.004, decay: rand(0.07, 0.12), peak: rand(0.09, 0.15) },
          }),
        );
        parts.push(tone(ctx, t, { freq: rand(90, 130), env: { attack: 0.002, decay: 0.06, peak: 0.07 } }));
        t += rand(0.15, 0.23);
      }
      break;
    }
    case "tool-tap": {
      parts.push(noiseBurst(ctx, at, { freq: 1400, q: 2.2, env: { attack: 0.001, decay: 0.028, peak: 0.16 } }));
      parts.push(tone(ctx, at + 0.002, { freq: 520, env: { attack: 0.002, decay: 0.045, peak: 0.08 } }));
      break;
    }
    case "kitchen-chop": {
      const hit = at + .078;
      parts.push(
        noiseBurst(ctx, at, { freq: 1600, sweepTo: 5500, q: 1, env: { attack: .055, decay: .06, peak: .08 } }),
        noiseBurst(ctx, hit, { freq: 3700, sweepTo: 900, q: 1.2, env: { attack: .001, decay: .095, peak: .32 } }),
        tone(ctx, hit, { freq: rand(440, 530), sweepTo: 170, env: { attack: .002, decay: .082, peak: .15 } }),
      );
      break;
    }
    case "kitchen-fold": {
      parts.push(
        noiseBurst(ctx, at, { freq: 1400, sweepTo: 390, q: .8, env: { attack: .075, decay: .19, peak: .25 } }),
        tone(ctx, at + .085, { freq: rand(230, 290), sweepTo: 82, env: { attack: .01, decay: .15, peak: .16 } }),
        tone(ctx, at + .17, { freq: 280, sweepTo: 510, env: { attack: .009, decay: .08, peak: .04 } }),
      );
      break;
    }
    case "kitchen-clink": {
      const base = rand(1100, 1160);
      parts.push(
        tone(ctx, at, { freq: 290, env: { attack: .002, decay: .08, peak: .09 } }),
        tone(ctx, at, { freq: base, env: { attack: .002, decay: .23, peak: .095 } }),
        tone(ctx, at, { freq: base * 2.61, env: { attack: .001, decay: .15, peak: .047 } }),
      );
      break;
    }
    case "kitchen-sizzle": {
      parts.push(noiseBurst(ctx, at, { freq: 4400, q: .7, env: { attack: .06, decay: .47, peak: .095 } }));
      for (let i = 0; i < 8; i++) {
        parts.push(noiseBurst(ctx, at + rand(0, .28), {
          freq: rand(1700, 6500), q: 2, env: { attack: .001, decay: rand(.012, .055), peak: .11 },
        }));
      }
      break;
    }
    case "kitchen-bubble": {
      for (const delay of [0, rand(.07, .14), .21]) {
        const freq = rand(240, 520);
        parts.push(tone(ctx, at + delay, { freq, sweepTo: freq * 2.1, env: { attack: .007, decay: .07, peak: .13 } }));
      }
      break;
    }
    case "kitchen-tray": {
      parts.push(noiseBurst(ctx, at, { freq: 750, sweepTo: 2700, q: 1.7, env: { attack: .085, decay: .27, peak: .31 } }));
      for (const freq of [440, 937, 1780]) {
        parts.push(tone(ctx, at + .21, { freq, env: { attack: .002, decay: .17, peak: .062 } }));
      }
      break;
    }
    case "kitchen-spark": {
      for (const [i, freq] of [1480, 2217].entries()) {
        parts.push(tone(ctx, at + .1 + i * .065, { freq, env: { attack: .004, decay: .23, peak: .078 } }));
      }
      break;
    }
    case "leaf-snip": {
      parts.push(
        noiseBurst(ctx, at, {
          freq: 3400,
          sweepTo: 2200,
          q: 3.2,
          env: { attack: 0.001, decay: 0.03, peak: 0.22 },
        }),
      );
      parts.push(
        noiseBurst(ctx, at + 0.03, {
          freq: 1800,
          q: 1.6,
          env: { attack: 0.006, decay: rand(0.06, 0.1), peak: 0.1 },
        }),
      );
      break;
    }
  }

  const trim = ctx.createGain();
  trim.gain.value = VOICE_TRIM[voice] ?? 1;
  trim.connect(destination);

  let stopAt = at;
  for (const part of parts) {
    part.out.connect(trim);
    stopAt = Math.max(stopAt, part.stopAt);
  }
  if (parts.length === 0) trim.disconnect();
  return stopAt;
}
