import type * as Phaser from "phaser";
import { BITE, MELEE } from "@/lib/stackstrike/content";
import {
  arcPoints,
  blend,
  knifeLook,
  NEUTRAL,
  RECOIL_SECONDS,
  recoilLook,
  reelLook,
  rearLook,
  riseLook,
  shambleLook,
  slash,
  SNAP_SECONDS,
  snapLook,
  stepLook,
  swellLook,
  wedgePoints,
  type Look,
} from "@/lib/stackstrike/personfx";
import { biteWindup } from "@/lib/stackstrike/sim";
import type { EnemyDefinition, EnemyState, PlayerState, Vec } from "@/lib/stackstrike/types";

/** The last share of a bite's wind-up, when the body snaps forward and flashes. */
const STRIKE_SHARE = 0.7;
const DUST = 0xd6c595;
const DUST_DARK = 0xa88f62;

/** A bite that has just come down, so the body can be thrown forward and settle. */
interface Snap {
  age: number;
  angle: number;
  hit: boolean;
}

/** What the scene gives it: how hard to draw, whether to hold back motion, and where to put a speck of dust. */
export interface PersonFxOptions {
  lowQuality: () => boolean;
  reducedMotion: () => boolean;
  emit: (x: number, y: number, vx: number, vy: number, life: number, color: number, size: number) => void;
}

/**
 * The motion and ground marks for the people. It holds the bits that live for a moment (a bite coming down,
 * a flinch) and draws the bite warning and the knife. The numbers are in lib/stackstrike/personfx.ts.
 */
export class PersonFx {
  private clock = 0;
  private snaps = new Map<number, Snap>();
  /** Seconds since each zombie was first seen, so it can rise into view. */
  private ages = new Map<number, number>();
  private recoil: { age: number; angle: number } | null = null;
  /** Which way the next knife swing goes: it alternates, so a second swing comes back the way the first went. */
  private knifeDir: 1 | -1 = 1;

  constructor(private readonly options: PersonFxOptions) {}

  clear(): void {
    this.snaps.clear();
    this.ages.clear();
    this.recoil = null;
  }

  /** Called every frame. */
  update(dt: number, enemies: readonly EnemyState[]): void {
    this.clock += dt;
    for (const enemy of enemies) this.ages.set(enemy.id, (this.ages.get(enemy.id) ?? 0) + dt);
    // Something is only forgotten once a zombie has gone, so the lookup is built only then.
    if (this.ages.size !== enemies.length) {
      const present = new Set(enemies.map((enemy) => enemy.id));
      for (const id of this.ages.keys()) if (!present.has(id)) this.ages.delete(id);
    }
    for (const [id, snap] of this.snaps) {
      snap.age += dt;
      if (snap.age >= SNAP_SECONDS.miss || !this.ages.has(id)) this.snaps.delete(id);
    }
    if (this.recoil) {
      this.recoil.age += dt;
      if (this.recoil.age >= RECOIL_SECONDS) this.recoil = null;
    }
  }

  /** A bite has come down. The zombie is thrown forward by it, and a miss kicks up dirt where it clawed at nothing. */
  bite(id: number, at: Vec, angle: number, hit: boolean): void {
    this.snaps.set(id, { age: 0, angle, hit });
    if (hit || this.options.lowQuality()) return;
    for (let n = 0; n < 5; n += 1) {
      const spread = angle + (Math.random() - 0.5) * 1.4;
      const pace = 40 + Math.random() * 50;
      this.options.emit(at.x + Math.cos(angle) * 14, at.y + 18, Math.cos(spread) * pace, Math.sin(spread) * pace * 0.5, 0.4, n % 2 === 0 ? DUST : DUST_DARK, 2 + Math.random() * 3);
    }
  }

  /** The player has been hit by something at `from`: they are thrown back, away from it. */
  hurt(player: Vec, from: Vec): void {
    this.recoil = { age: 0, angle: Math.atan2(player.y - from.y, player.x - from.x) };
  }

  /** The knife has swung. The next one sweeps back the other way. */
  knife(): void {
    this.knifeDir = this.knifeDir === 1 ? -1 : 1;
  }

  /** A zombie tore a board: whichever one is at the window lunges at it. */
  tear(gate: Vec, enemies: readonly EnemyState[]): void {
    let best: EnemyState | null = null;
    let nearest = Infinity;
    for (const enemy of enemies) {
      if (!enemy.breaching) continue;
      const gap = Math.hypot(enemy.pos.x - gate.x, enemy.pos.y - gate.y);
      if (gap < nearest) {
        nearest = gap;
        best = enemy;
      }
    }
    if (best) this.snaps.set(best.id, { age: 0, angle: Math.atan2(gate.y - best.pos.y, gate.x - best.pos.x), hit: true });
  }

  /** Dust kicked up by a footfall, behind someone walking along `heading`. */
  footDust(feet: Vec, heading: number): void {
    if (this.options.lowQuality()) return;
    for (let n = 0; n < 2; n += 1) {
      const spread = heading + Math.PI + (Math.random() - 0.5) * 1.6;
      const pace = 18 + Math.random() * 26;
      this.options.emit(feet.x, feet.y, Math.cos(spread) * pace, Math.sin(spread) * pace * 0.6, 0.35, n === 0 ? DUST : DUST_DARK, 2 + Math.random() * 1.5);
    }
  }

  /** How a zombie is drawn this frame, from what it is doing. */
  zombieLook(enemy: EnemyState, def: EnemyDefinition, walked: number, moving: boolean, target: Vec): Look {
    const still = this.options.reducedMotion();
    const looks: Look[] = [];
    const biting = enemy.strike > 0;
    if (biting) {
      const total = biteWindup(def);
      const angle = Math.atan2(target.y - enemy.pos.y, target.x - enemy.pos.x);
      // With motion held back it still rears and strikes, which is the warning, but does not tremble.
      looks.push(rearLook(1 - enemy.strike / total, angle, still ? 0 : this.clock));
    }
    const snap = this.snaps.get(enemy.id);
    if (snap && !still) looks.push(snapLook(snap.age, snap.angle, snap.hit));
    if (def.boss) return blend(...looks);
    if (!still) {
      looks.push(reelLook(enemy.stagger, this.clock, enemy.id));
      if (!biting) looks.push(shambleLook(def.id, walked, moving));
      if (def.burst) {
        const away = Math.hypot(target.x - enemy.pos.x, target.y - enemy.pos.y);
        looks.push(swellLook(this.clock, enemy.id, Math.max(0, Math.min(1, 2 - away / def.burst.radius))));
      }
    }
    looks.push(riseLook(this.ages.get(enemy.id) ?? 1));
    return blend(...looks);
  }

  /** What to tint a zombie in the last moment of its wind-up, so the strike flashes. Nothing before that. */
  strikeTint(enemy: EnemyState, def: EnemyDefinition): number | null {
    if (enemy.strike <= 0) return null;
    const progress = 1 - enemy.strike / biteWindup(def);
    if (progress < STRIKE_SHARE) return null;
    return Math.sin(this.clock * 120) > 0 ? 0xff6a5a : 0xffd0c0;
  }

  /** How the player is drawn this frame: flinching from a hit, lunging with the knife, bobbing as they walk. */
  playerLook(player: PlayerState, walked: number, local = true): Look {
    if (this.options.reducedMotion()) return NEUTRAL;
    const swing = player.meleeSwing > 0 ? 1 - player.meleeSwing / MELEE.swingSeconds : 0;
    return blend(local && this.recoil ? recoilLook(this.recoil.age, this.recoil.angle) : NEUTRAL, knifeLook(swing, player.aim), stepLook(walked, player.moving, this.clock));
  }

  /** What shows over the ground: the red wedge under every bite being wound up, and the knife in the middle of its swing. */
  drawOver(fx: Phaser.GameObjects.Graphics, enemies: readonly EnemyState[], defOf: (id: string) => EnemyDefinition, players: readonly PlayerState[]): void {
    const low = this.options.lowQuality();
    for (const enemy of enemies) {
      if (enemy.strike <= 0) continue;
      // A zombie bites whoever on their feet is nearest.
      let player: PlayerState | null = null;
      for (const candidate of players) {
        if (candidate.health <= 0) continue;
        if (!player || Math.hypot(candidate.pos.x - enemy.pos.x, candidate.pos.y - enemy.pos.y) < Math.hypot(player.pos.x - enemy.pos.x, player.pos.y - enemy.pos.y)) player = candidate;
      }
      if (!player) continue;
      const def = defOf(enemy.defId);
      const progress = Math.max(0, Math.min(1, 1 - enemy.strike / biteWindup(def)));
      const toward = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
      // The ring is the real reach of the bite: whoever is inside it when it comes down is hit.
      const reach = def.radius + player.radius + def.attackRange + BITE.grace;
      const urgent = progress >= STRIKE_SHARE;
      const flash = urgent && Math.sin(this.clock * 120) > 0 ? 0.2 : 0;
      if (!low) {
        fx.fillStyle(0xff2a1f, 0.16 + 0.34 * progress + flash);
        fx.fillPoints(wedgePoints(enemy.pos, toward, reach + 4, 0.95, 8), true);
      }
      fx.lineStyle(3, urgent ? 0xffd0c0 : 0xff6a5a, 0.5 + 0.45 * progress);
      fx.strokeCircle(enemy.pos.x, enemy.pos.y, reach);
    }
    for (const player of players) if (player.meleeSwing > 0) this.drawKnife(fx, player);
  }

  /** The blade sweeping across the front of the player, with a pale trail behind it. */
  private drawKnife(fx: Phaser.GameObjects.Graphics, player: PlayerState): void {
    const progress = 1 - player.meleeSwing / MELEE.swingSeconds;
    const swing = slash(player.aim, MELEE.cone, this.knifeDir, progress);
    const centre = { x: player.pos.x, y: player.pos.y };
    const reach = player.radius + MELEE.reach + 8;
    const trail = arcPoints(centre, reach * 0.9, swing.from, swing.now, this.options.lowQuality() ? 6 : 12);
    fx.lineStyle(10, 0xdfe8f4, 0.26 * swing.alpha);
    fx.strokePoints(trail, false);
    fx.lineStyle(4, 0xffffff, 0.8 * swing.alpha);
    fx.strokePoints(trail, false);
    const dx = Math.cos(swing.now);
    const dy = Math.sin(swing.now);
    const base = { x: centre.x + dx * 8, y: centre.y + dy * 8 };
    const tip = { x: centre.x + dx * reach, y: centre.y + dy * reach };
    fx.lineStyle(8, 0x16161c, 0.9);
    fx.lineBetween(base.x, base.y, tip.x, tip.y);
    fx.lineStyle(5, 0xd8e0ea, 1);
    fx.lineBetween(base.x, base.y, tip.x, tip.y);
    fx.lineStyle(1.5, 0xffffff, 1);
    fx.lineBetween(base.x, base.y, tip.x, tip.y);
    fx.fillStyle(0xffffff, 1);
    fx.fillCircle(tip.x, tip.y, 3);
  }
}
