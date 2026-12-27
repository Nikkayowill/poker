import { WEAPONS } from "./content";
import { reloadTimeline } from "./reload";
import type { SimEvent, Vec } from "./types";

/**
 * Which sound an event makes, how loud and from which side, and what the music does. Pure: the scene's audio
 * object only plays what this says. The files in public/stackstrike/audio are made by scripts/stackstrike-audio.py.
 */

export const SOUND_GROUPS = {
  "shot-pistol": ["shot-pistol-1", "shot-pistol-2", "shot-pistol-3"],
  "shot-smg": ["shot-smg-1", "shot-smg-2", "shot-smg-3"],
  "shot-shotgun": ["shot-shotgun-1", "shot-shotgun-2"],
  "beam-fire": ["beam-fire-1", "beam-fire-2", "beam-fire-3"],
  "ice-fire": ["ice-fire-1", "ice-fire-2", "ice-fire-3"],
  "flame-fire": ["flame-fire-1", "flame-fire-2", "flame-fire-3"],
  "hit-enemy": ["hit-enemy-1", "hit-enemy-2"],
  "hit-player": ["hit-player-1", "hit-player-2"],
  kill: ["kill-1", "kill-2"],
  ricochet: ["ricochet-1", "ricochet-2", "ricochet-3"],
  "step-soft": ["step-soft-1", "step-soft-2", "step-soft-3", "step-soft-4"],
  "step-boot": ["step-boot-1", "step-boot-2", "step-boot-3", "step-boot-4"],
  "zombie-groan": ["zombie-groan-1", "zombie-groan-2", "zombie-groan-3", "zombie-groan-4", "zombie-groan-5", "zombie-groan-6", "zombie-groan-7", "zombie-groan-8", "zombie-groan-9", "zombie-groan-10", "zombie-groan-11", "zombie-groan-12"],
  "zombie-snarl": ["zombie-snarl-1", "zombie-snarl-2", "zombie-snarl-3", "zombie-snarl-4", "zombie-snarl-5", "zombie-snarl-6"],
  "zombie-pain": ["zombie-pain-1", "zombie-pain-2", "zombie-pain-3", "zombie-pain-4", "zombie-pain-5", "zombie-pain-6", "zombie-pain-7"],
  "zombie-die": ["zombie-die-1", "zombie-die-2", "zombie-die-3", "zombie-die-4", "zombie-die-5"],
  "knife-swing": ["knife-swing-1", "knife-swing-2", "knife-swing-3"],
  "knife-hit": ["knife-hit-1", "knife-hit-2", "knife-hit-3"],
  gore: ["gore-1", "gore-2", "gore-3", "gore-4"],
  casing: ["casing-1", "casing-2", "casing-3"],
  "plank-knock": ["plank-knock-1", "plank-knock-2", "plank-knock-3"],
  "plank-crack": ["plank-crack-1", "plank-crack-2", "plank-crack-3"],
} as const;

export type SoundGroup = keyof typeof SOUND_GROUPS;

export const SINGLE_SOUNDS = [
  "reload-pistol",
  "reload-smg",
  "reload-shotgun",
  "beam-overheat",
  "tank-refill",
  "tail-pistol",
  "tail-smg",
  "tail-shotgun",
  "draw-pistol",
  "draw-smg",
  "draw-shotgun",
  "shotgun-rack",
  "empty-click",
  "swap",
  "alarm",
  "dead",
  "pickup-small",
  "pickup-main",
  "heart-slow",
  "heart-fast",
  "round-start",
  "round-end",
  "ambient-night",
  "ui-click",
  "ui-confirm",
  "ui-back",
] as const;

export const MUSIC_TRACKS = ["music-calm", "music-fight"] as const;

export type SoundName = (typeof SINGLE_SOUNDS)[number] | (typeof SOUND_GROUPS)[SoundGroup][number];

export const ALL_SOUNDS: readonly SoundName[] = [...SINGLE_SOUNDS, ...Object.values(SOUND_GROUPS).flat()];

export function pick<G extends SoundGroup>(group: G, roll: number): (typeof SOUND_GROUPS)[G][number] {
  const takes = SOUND_GROUPS[group];
  return takes[Math.min(takes.length - 1, Math.floor(roll * takes.length))];
}

export interface Cue {
  name: SoundName;
  volume: number;
  rate: number;
  pan: number;
  delay: number;
}

const cue = (name: SoundName, volume: number, extra: Partial<Omit<Cue, "name" | "volume">> = {}): Cue => ({ name, volume, rate: 1, pan: 0, delay: 0, ...extra });

export const HEARING_RANGE = 900;
export const MUFFLE = 0.5;
const PAN_RANGE = 420;

export function hearing(listener: Vec, source: Vec, blocked: boolean): { gain: number; pan: number } {
  const distance = Math.hypot(source.x - listener.x, source.y - listener.y);
  const near = Math.max(0, 1 - distance / HEARING_RANGE);
  const gain = near ** 1.6 * (blocked ? MUFFLE : 1);
  const pan = Math.max(-1, Math.min(1, (source.x - listener.x) / PAN_RANGE)) * 0.75;
  return { gain, pan };
}

const AUDIBLE = 0.04;

export interface CueContext {
  weaponId: string;
  shot?: { rate: number; volume: number };
  listener: Vec;
  ammo?: { left: number; size: number };
  blocked: (point: Vec) => boolean;
  roll: () => number;
}

export const PAIN_CHANCE = 0.3;
export const PAIN_CHANCE_PRECISE = 0.6;

const VOICE_RATE: Record<string, number> = { walker: 1, runner: 1.22, bloater: 0.72, spitter: 1.1, armored: 0.85, foreman: 0.55, butcher: 0.6, drover: 0.9 };

export function voiceRate(defId: string): number {
  return VOICE_RATE[defId] ?? 1;
}

/** Each zombie keeps one pitch and a lean toward certain takes, by its id. */
export function voiceOf(id: number | undefined): { pitch: number; lean: number } {
  if (id === undefined) return { pitch: 1, lean: 0 };
  const h = Math.imul(id + 1, 2654435761) >>> 0;
  const unit = (h % 1000) / 1000;
  return { pitch: 0.86 + unit * 0.28, lean: ((h >>> 10) % 1000) / 1000 };
}

function ownRoll(lean: number, roll: () => number): number {
  return (lean + roll() * 0.3) % 1;
}

const PLAYER_GUN_VOLUME: Record<string, number> = { pistol: 0.6, smg: 0.65, shotgun: 0.9, boomstick: 0.9, laserbeamer: 0.5, mrfreeze: 0.6, flamethrower: 0.55, m4: 0.65 };
const SHOT_GROUP: Record<string, SoundGroup> = { boomstick: "shot-shotgun", laserbeamer: "beam-fire", mrfreeze: "ice-fire", flamethrower: "flame-fire", m4: "shot-smg" };

const streamGap = (weaponId: string): number | undefined => WEAPONS[weaponId]?.trait?.stream?.gap;

export class StreamGate {
  private last = -Infinity;
  allows(weaponId: string, now: number): boolean {
    const gap = streamGap(weaponId);
    if (gap === undefined) return true;
    if (now - this.last < gap) return false;
    this.last = now;
    return true;
  }
}

const TAIL_VOLUME = 0.42;
const TAIL: Record<string, SoundName> = { pistol: "tail-pistol", smg: "tail-smg", shotgun: "tail-shotgun" };
const DRAW: Record<string, SoundName> = { pistol: "draw-pistol", smg: "draw-smg", shotgun: "draw-shotgun" };

function jitter(roll: () => number, spread = 0.08): number {
  return 1 - spread / 2 + roll() * spread;
}

export function landingCues(roll: () => number, speed: number, kind: "brass" | "shell" | "mag"): Cue[] {
  const loud = Math.max(0.12, Math.min(1, speed));
  if (kind === "mag") return [cue(pick("casing", roll()), 0.4 * loud, { rate: 0.42 + roll() * 0.08 })];
  if (kind === "shell") return [cue(pick("casing", roll()), 0.2 * loud, { rate: 0.62 + roll() * 0.1 })];
  return [cue(pick("casing", roll()), 0.26 * loud, { rate: 0.92 + roll() * 0.22 })];
}

export function drawCues(weaponId: string): Cue[] {
  return [cue(DRAW[weaponId] ?? DRAW.pistol, 0.7)];
}

export function cuesFor(event: SimEvent, ctx: CueContext): Cue[] {
  const near = (at: Vec) => hearing(ctx.listener, at, ctx.blocked(at));
  switch (event.type) {
    case "shot": {
      const group: SoundGroup = SHOT_GROUP[ctx.weaponId] ?? (ctx.weaponId === "smg" ? "shot-smg" : ctx.weaponId === "shotgun" ? "shot-shotgun" : "shot-pistol");
      const rate = ctx.shot?.rate ?? 1;
      const out = [cue(pick(group, ctx.roll()), (PLAYER_GUN_VOLUME[ctx.weaponId] ?? 0.6) * (ctx.shot?.volume ?? 1), { rate: rate * jitter(ctx.roll) })];
      if (streamGap(ctx.weaponId) !== undefined) return out;
      if (ctx.shot) out.push(cue(pick("ricochet", ctx.roll()), 0.3, { rate: 1.5 + ctx.roll() * 0.2, delay: 0.02 }));
      out.push(cue(TAIL[ctx.weaponId] ?? TAIL.pistol, TAIL_VOLUME));
      if (ctx.weaponId === "shotgun") out.push(cue("shotgun-rack", 0.5, { delay: 0.5 }));
      if (ctx.ammo && ctx.weaponId !== "shotgun" && ctx.ammo.left <= Math.max(2, Math.floor(ctx.ammo.size * 0.2))) {
        out.push(cue("empty-click", 0.3, { rate: 1.9 - 0.15 * ctx.ammo.left, delay: 0.07 }));
      }
      return out;
    }
    case "hit": {
      if (event.target === "player") return [cue(pick("hit-player", ctx.roll()), 1), cue(pick("zombie-snarl", ctx.roll()), 0.8, { rate: jitter(ctx.roll, 0.12), delay: 0.03 })];
      const h = near(event.pos);
      if (h.gain < AUDIBLE) return [];
      const voice = voiceOf(event.id);
      const out = [
        cue(pick("hit-enemy", ctx.roll()), 0.6 * h.gain, { rate: jitter(ctx.roll), pan: h.pan }),
        cue(pick("gore", ctx.roll()), (event.precision ? 0.95 : 0.8) * h.gain, { rate: event.precision ? 0.9 : jitter(ctx.roll, 0.16), pan: h.pan, delay: 0.005 }),
      ];
      // Not every bullet draws a cry, or a spray of fire would be one long scream.
      if (ctx.roll() < (event.precision ? PAIN_CHANCE_PRECISE : PAIN_CHANCE)) {
        out.push(cue(pick("zombie-pain", ownRoll(voice.lean, ctx.roll)), 0.7 * h.gain, { rate: voice.pitch * jitter(ctx.roll, 0.1), pan: h.pan, delay: 0.02 }));
      }
      return out;
    }
    case "melee": {
      const swing = cue(pick("knife-swing", ctx.roll()), 0.85, { rate: jitter(ctx.roll, 0.14) });
      if (!event.hit) return [swing];
      return [swing, cue(pick("knife-hit", ctx.roll()), 1, { rate: jitter(ctx.roll, 0.12), delay: 0.07 })];
    }
    case "bitewind": {
      const h = near(event.pos);
      if (h.gain < AUDIBLE) return [];
      const voice = voiceOf(event.id);
      const group: SoundGroup = voice.lean < 0.5 ? "zombie-snarl" : "zombie-groan";
      return [cue(pick(group, ownRoll(voice.lean, ctx.roll)), 0.9 * h.gain, { rate: voiceRate(event.defId) * voice.pitch * 0.9 * jitter(ctx.roll, 0.08), pan: h.pan })];
    }
    case "spitwind": {
      const h = near(event.pos);
      if (h.gain < AUDIBLE) return [];
      const voice = voiceOf(event.id);
      return [cue(pick("zombie-groan", ownRoll(voice.lean, ctx.roll)), 0.8 * h.gain, { rate: voiceRate("spitter") * voice.pitch * 1.15, pan: h.pan })];
    }
    case "spit": {
      const h = near(event.pos);
      return h.gain < AUDIBLE ? [] : [cue(pick("gore", ctx.roll()), 0.6 * h.gain, { rate: 1.5 + ctx.roll() * 0.2, pan: h.pan })];
    }
    case "spitburst": {
      const h = near(event.pos);
      return h.gain < AUDIBLE ? [] : [cue(pick("gore", ctx.roll()), (event.hit ? 0.5 : 0.35) * h.gain, { rate: event.hit ? 1.1 : 1.35, pan: h.pan })];
    }
    case "bite":
      // The hurt is the "hit" event that comes with it. A miss is silent.
      return [];
    case "wall": {
      const h = near(event.pos);
      return h.gain < AUDIBLE ? [] : [cue(pick("ricochet", ctx.roll()), 0.5 * h.gain, { rate: 0.9 + ctx.roll() * 0.25, pan: h.pan })];
    }
    case "kill": {
      const h = near(event.pos);
      if (h.gain < AUDIBLE) return [];
      const voice = voiceOf(event.id);
      return [
        cue(pick("kill", ctx.roll()), 0.9 * h.gain, { rate: jitter(ctx.roll), pan: h.pan }),
        cue(pick("zombie-die", ownRoll(voice.lean, ctx.roll)), 0.95 * h.gain, { rate: voiceRate(event.defId) * voice.pitch * jitter(ctx.roll, 0.08), pan: h.pan, delay: 0.04 }),
      ];
    }
    case "overheat":
      return [cue("beam-overheat", 0.7)];
    case "reload": {
      if (WEAPONS[ctx.weaponId]?.trait?.tank) {
        const tank = reloadTimeline(ctx.weaponId, WEAPONS[ctx.weaponId]?.reloadDuration ?? 2.2);
        return [cue("tank-refill", 0.7, { delay: tank.delay })];
      }
      const name = ctx.weaponId === "smg" ? "reload-smg" : ctx.weaponId === "shotgun" ? "reload-shotgun" : "reload-pistol";
      // Started late enough that its last click is the magazine going in, where the animation puts it.
      const line = reloadTimeline(ctx.weaponId, WEAPONS[ctx.weaponId]?.reloadDuration ?? 1.4);
      return [cue(name, 0.7, { delay: line.delay })];
    }
    case "dry":
      return [cue("empty-click", 0.8)];
    case "pickup":
      return [cue("pickup-main", 0.8)];
    case "wave":
      return [cue("round-start", 0.9)];
    case "nuke":
      return [cue(pick("shot-shotgun", ctx.roll()), 1, { rate: 0.55 }), cue("alarm", 0.5, { delay: 0.15 })];
    case "maxammo":
      return [cue("ui-confirm", 0.7), cue("reload-smg", 0.5, { delay: 0.1 })];
    case "carpenter":
      return [cue("pickup-small", 0.7), cue("swap", 0.7, { delay: 0.12 }), cue("swap", 0.7, { delay: 0.3 })];
    case "board": {
      const h = near(event.pos);
      if (event.kind === "fix") return [cue(pick("plank-knock", ctx.roll()), 0.85, { rate: jitter(ctx.roll, 0.12) })];
      if (h.gain < AUDIBLE) return [];
      if (event.kind === "gone") {
        return [cue(pick("plank-crack", ctx.roll()), 0.9 * h.gain, { rate: 0.8, pan: h.pan }), cue(pick("zombie-snarl", ctx.roll()), 0.8 * h.gain, { pan: h.pan, delay: 0.05 })];
      }
      const out = [cue(pick("plank-crack", ctx.roll()), 0.7 * h.gain, { rate: 0.95 + ctx.roll() * 0.2, pan: h.pan })];
      if (ctx.roll() < 0.4) out.push(cue(pick("zombie-snarl", ctx.roll()), 0.6 * h.gain, { rate: 0.9 + ctx.roll() * 0.2, pan: h.pan, delay: 0.04 }));
      return out;
    }
    case "buy":
      return [cue("pickup-main", 0.7, { rate: 0.9 })];
    case "perk":
      return [cue("ui-confirm", 0.9), cue("pickup-main", 0.7, { rate: 0.8, delay: 0.12 }), cue("reload-smg", 0.5, { delay: 0.3 })];
    case "power":
      return [cue("alarm", 0.45), cue("ui-confirm", 0.9, { rate: 0.8, delay: 0.1 }), cue("round-start", 0.6, { rate: 1.1, delay: 0.5 })];
    case "log":
      return [cue("pickup-small", 0.7, { rate: 0.9 })];
    case "fuse":
      return [cue("pickup-main", 0.8, { rate: 1.4 }), cue("ui-confirm", 0.6, { delay: 0.08 })];
    case "lockdown":
      return [cue("alarm", 0.8), cue("round-start", 0.8, { rate: 0.8, delay: 0.3 })];
    case "eggdone":
      return [cue("round-end", 0.9), cue("ui-confirm", 0.9, { delay: 0.2 }), cue("pickup-main", 0.8, { rate: 1.2, delay: 0.5 })];
    case "bossrise":
      return [cue("alarm", 0.7, { rate: 0.7 }), cue(pick("zombie-snarl", ctx.roll()), 0.8, { rate: 0.5, delay: 0.25 })];
    case "bosswake":
      return [cue("alarm", 0.9, { rate: 0.7 }), cue(pick("zombie-snarl", ctx.roll()), 1, { rate: 0.5, delay: 0.25 }), cue(pick("shot-shotgun", ctx.roll()), 0.8, { rate: 0.5, delay: 0.1 })];
    case "rage":
      return [cue(pick("zombie-snarl", ctx.roll()), 1, { rate: 0.4 }), cue("alarm", 0.7, { rate: 0.55, delay: 0.15 }), cue(pick("shot-shotgun", ctx.roll()), 0.7, { rate: 0.45, delay: 0.3 })];
    case "roar": {
      const h = near(event.pos);
      return [cue(pick("zombie-snarl", ctx.roll()), Math.max(0.5, h.gain), { rate: 0.45, pan: h.pan }), cue(pick("zombie-snarl", ctx.roll()), Math.max(0.4, 0.8 * h.gain), { rate: 0.6, pan: h.pan, delay: 0.18 })];
    }
    case "slamwind": {
      const h = near(event.pos);
      return [cue(pick("zombie-snarl", ctx.roll()), Math.max(0.5, h.gain), { rate: 0.4, pan: h.pan }), cue("alarm", 0.4 * Math.max(0.5, h.gain), { rate: 0.6, delay: 0.15 })];
    }
    case "slam": {
      const h = near(event.pos);
      return [cue(pick("shot-shotgun", ctx.roll()), Math.max(0.6, h.gain), { rate: 0.35, pan: h.pan }), cue(pick("hit-player", ctx.roll()), Math.max(0.5, h.gain), { rate: 0.5, pan: h.pan, delay: 0.05 })];
    }
    case "leapwind": {
      const h = near(event.pos);
      return [cue(pick("zombie-snarl", ctx.roll()), Math.max(0.4, h.gain), { rate: 0.9, pan: h.pan }), cue("alarm", 0.3 * Math.max(0.5, h.gain), { rate: 1.9, delay: 0.1 })];
    }
    case "scream": {
      const h = near(event.pos);
      return [cue(pick("zombie-snarl", ctx.roll()), Math.max(0.6, h.gain), { rate: 1.3, pan: h.pan }), cue("alarm", 0.6 * Math.max(0.5, h.gain), { rate: 1.2, delay: 0.1 })];
    }
    case "puddle": {
      const h = near(event.pos);
      return [cue(pick("hit-player", ctx.roll()), 0.5 * Math.max(0.5, h.gain), { rate: 0.6, pan: h.pan })];
    }
    case "charge": {
      const h = near(event.pos);
      return [cue(pick("zombie-snarl", ctx.roll()), Math.max(0.4, h.gain), { rate: 0.7, pan: h.pan }), cue("alarm", 0.35 * Math.max(0.5, h.gain), { rate: 1.6, delay: 0.1 })];
    }
    case "bossdown":
      return [cue(pick("shot-shotgun", ctx.roll()), 1, { rate: 0.5 }), cue("round-end", 0.9, { delay: 0.3 }), cue("ui-confirm", 0.9, { delay: 0.7 }), cue("pickup-main", 0.8, { rate: 1.2, delay: 1 })];
    case "won":
    case "town":
      return [cue("round-end", 0.9), cue("ui-confirm", 0.9, { delay: 0.4 })];
    case "pack":
      return [cue("ui-confirm", 0.9), cue("shotgun-rack", 0.7, { delay: 0.2 }), cue("pickup-main", 0.7, { rate: 1.3, delay: 0.45 })];
    case "portal":
      return [cue("ui-confirm", 0.8, { rate: 0.6 }), cue("pickup-main", 0.7, { rate: 0.7, delay: 0.15 })];
    case "boxspin":
      return [cue("ui-confirm", 0.8), cue("pickup-main", 0.5, { rate: 1.1, delay: 0.5 }), cue("pickup-main", 0.5, { rate: 1.3, delay: 1.1 }), cue("pickup-main", 0.5, { rate: 1.5, delay: 1.7 })];
    case "boxland":
      return [cue("shotgun-rack", 0.8, { rate: 0.9 })];
    case "boxtake":
      return event.taken ? [cue("pickup-main", 0.9, { rate: 1.2 }), cue("shotgun-rack", 0.7, { delay: 0.15 })] : [];
    case "shatter":
      return [cue(pick("ricochet", ctx.roll()), 0.5, { rate: 1.8 })];
    case "denied":
      return [cue("empty-click", 0.7)];
    case "barrel": {
      const h = near(event.pos);
      return [cue(pick("shot-shotgun", ctx.roll()), Math.max(0.35, 0.95 * h.gain), { rate: 0.62, pan: h.pan })];
    }
    case "throw":
      return [cue("swap", 0.7, { rate: 1.5 }), cue(pick("knife-swing", ctx.roll()), 0.55, { rate: 0.7, delay: 0.08 })];
    case "blast": {
      const h = near(event.pos);
      return [cue(pick("shot-shotgun", ctx.roll()), Math.max(0.4, h.gain), { rate: 0.5, pan: h.pan }), cue("tail-shotgun", Math.max(0.3, 0.8 * h.gain), { delay: 0.05, pan: h.pan })];
    }
    case "burst": {
      const h = near(event.pos);
      return h.gain < AUDIBLE ? [] : [cue(pick("shot-shotgun", ctx.roll()), 0.55 * h.gain, { rate: 0.85, pan: h.pan })];
    }
    case "waveclear":
      return [cue("round-end", 0.7)];
    case "dead":
      return [cue("dead", 1)];
    case "down":
    case "revive":
    case "bleedout":
    case "respawn":
      return [];
  }
}

export const GROAN_GAP = 3.2;
export const GROAN_FLOOR = 0.7;

export class Groaner {
  private wait = 1.5;

  update(dt: number, enemies: readonly { id?: number; pos: Vec; defId: string }[], ctx: CueContext): Cue[] {
    this.wait -= dt;
    if (this.wait > 0) return [];
    this.wait = Math.max(GROAN_FLOOR, (GROAN_GAP / (1 + enemies.length * 0.25)) * (0.6 + ctx.roll() * 0.8));
    const heard = enemies
      .map((enemy) => ({ enemy, ...hearing(ctx.listener, enemy.pos, ctx.blocked(enemy.pos)) }))
      .filter((one) => one.gain >= AUDIBLE);
    if (heard.length === 0) return [];
    const one = heard[Math.min(heard.length - 1, Math.floor(ctx.roll() * heard.length))];
    const voice = voiceOf(one.enemy.id);
    return [cue(pick("zombie-groan", ownRoll(voice.lean, ctx.roll)), 0.8 * one.gain, { rate: voiceRate(one.enemy.defId) * voice.pitch * jitter(ctx.roll, 0.08), pan: one.pan })];
  }

  reset(): void {
    this.wait = 1.5;
  }
}

const MIN_GAP: Record<string, number> = {
  "zombie-pain": 0.16,
  "zombie-snarl": 0.2,
  "zombie-die": 0.08,
  "zombie-groan": 0.25,
  "hit-enemy": 0.03,
  gore: 0.04,
  "knife-swing": 0.15,
  "knife-hit": 0.1,
  "tail-pistol": 0.2,
  "tail-smg": 0.5,
  "tail-shotgun": 0.3,
  casing: 0.04,
};

export class CueLimiter {
  private last = new Map<string, number>();

  allow(name: string, now: number): boolean {
    const group = name.replace(/-\d+$/, "");
    const gap = MIN_GAP[group];
    if (gap === undefined) return true;
    const before = this.last.get(group);
    if (before !== undefined && now - before < gap) return false;
    this.last.set(group, now);
    return true;
  }
}

export class StepCounter {
  private carried = 0;

  constructor(private readonly stride: number) {}

  advance(distance: number): number {
    this.carried += distance;
    const steps = Math.floor(this.carried / this.stride);
    this.carried -= steps * this.stride;
    return steps;
  }

  reset(): void {
    this.carried = 0;
  }
}

export const PLAYER_STRIDE = 58;

export function playerStep(roll: () => number): Cue {
  return cue(pick("step-soft", roll()), 0.5, { rate: 0.95 + roll() * 0.1 });
}

export interface MusicMix {
  calm: number;
  fight: number;
  ambient: number;
  heartSlow: number;
  heartFast: number;
}

export interface MusicInput {
  hunted: boolean;
  strain: number;
  ending: "none" | "dead" | "won";
}

export const FADE_IN = 1.2;
export const FADE_OUT = 2.4;
export const HUNT_HOLD = 4;

export function readStrain(health: number, maxHealth: number): number {
  return maxHealth <= 0 ? 0 : Math.max(0, Math.min(1, 1 - health / maxHealth));
}

function smoothstep(lo: number, hi: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

function slew(from: number, to: number, seconds: number, dt: number): number {
  const step = dt / seconds;
  return from < to ? Math.min(to, from + step) : Math.max(to, from - step);
}

export class MusicDirector {
  private mix: MusicMix = { calm: 0, fight: 0, ambient: 0, heartSlow: 0, heartFast: 0 };
  private hunting = false;
  private calm = 0;

  update(dt: number, input: MusicInput): MusicMix {
    if (input.hunted) {
      this.hunting = true;
      this.calm = 0;
    } else {
      this.calm += dt;
      if (this.calm >= HUNT_HOLD) this.hunting = false;
    }
    const over = input.ending !== "none";
    const duck = input.ending === "dead" ? 0.12 : input.ending === "won" ? 0.7 : 1;
    const tension = Math.max(0, Math.min(1, (input.strain - 0.08) / 0.92));

    const target: MusicMix = {
      calm: this.hunting ? 0 : duck,
      fight: this.hunting ? duck : 0,
      ambient: input.ending === "dead" ? 0.3 : 1,
      heartSlow: over || this.hunting ? 0 : smoothstep(0.1, 0.55, tension) * (1 - smoothstep(0.5, 0.9, tension)),
      heartFast: over ? 0 : this.hunting ? 0.25 : smoothstep(0.45, 0.95, tension) * 0.85,
    };
    const next = { ...this.mix };
    for (const key of Object.keys(target) as (keyof MusicMix)[]) {
      next[key] = slew(this.mix[key], target[key], target[key] > this.mix[key] ? FADE_IN : FADE_OUT, dt);
    }
    this.mix = next;
    return this.mix;
  }

  reset(): void {
    this.mix = { calm: 0, fight: 0, ambient: 0, heartSlow: 0, heartFast: 0 };
    this.hunting = false;
    this.calm = 0;
  }
}
