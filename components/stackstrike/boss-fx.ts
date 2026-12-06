import type * as Phaser from "phaser";
import {
  CHARGE_POSE,
  chevrons,
  cracks,
  crouchPose,
  dizzyDots,
  dustBehind,
  dustRing,
  emberRate,
  PLAIN_POSE,
  ringDone,
  ringLook,
  risePose,
  roarPose,
  seedAt,
  sleepPose,
  WINDED_POSE,
  type Pose,
  type Ring,
  type Speck,
} from "@/lib/stackstrike/bossfx";
import { FEET, LOOKS, PEOPLE_SCALE } from "@/lib/stackstrike/people";
import type { EnemyDefinition, EnemyState, Vec } from "@/lib/stackstrike/types";

/** How long the cracks a slam leaves stay on the ground, in seconds. */
const CRACK_LIFE = 7;
/** Most slam cracks kept on the ground at once. */
const CRACK_CAP = { normal: 4, low: 2 } as const;
const DUST = 0xe2d2a4;
const DUST_DARK = 0xb09468;
const EMBER = [0, 0xffb347, 0xff6a3a] as const;

interface Crack {
  x: number;
  y: number;
  radius: number;
  seed: number;
  age: number;
}

/** What the scene gives it: how hard to draw, and where to put a speck of dust or an ember. */
export interface BossFxOptions {
  lowQuality: () => boolean;
  reducedMotion: () => boolean;
  emit: (x: number, y: number, vx: number, vy: number, life: number, color: number, size: number) => void;
}

/**
 * The extra a boss gets: the way it crouches, rises and slumps, the rings and cracks a slam leaves, dust off a
 * lunge, the arrows marching down its lane, dizzy dots when it is winded, and embers once it is angry. The
 * numbers are in lib/stackstrike/bossfx.ts; this keeps what is alive and draws it.
 */
export class BossFx {
  private rings: Ring[] = [];
  private cracks: Crack[] = [];
  private clock = 0;
  /** What each boss was doing last frame, so a change of mode can set something off. */
  private modes = new Map<number, string>();
  /** Part-way to the next ember or puff of dust, per boss. */
  private embers = new Map<number, number>();
  private puffs = new Map<number, number>();

  constructor(private readonly options: BossFxOptions) {}

  clear(): void {
    this.rings = [];
    this.cracks = [];
    this.modes.clear();
    this.embers.clear();
    this.puffs.clear();
  }

  /** How the boss's body is stretched and moved this frame. Anything that is not a boss stands as it is. */
  poseFor(enemy: EnemyState, def: EnemyDefinition): Pose {
    const act = enemy.act;
    const traits = def.boss;
    if (!act || !traits) return PLAIN_POSE;
    const still = this.options.reducedMotion();
    switch (act.mode) {
      case "dormant":
        return sleepPose(this.clock, enemy.id);
      case "windup":
        return crouchPose(1 - act.left / traits.windup, this.clock, still);
      case "slam":
        return traits.slam ? risePose(1 - act.left / traits.slam.windup, still) : PLAIN_POSE;
      case "roar":
        return roarPose(this.clock, still);
      case "charge":
        return CHARGE_POSE;
      default:
        return enemy.stagger > 0 ? WINDED_POSE : PLAIN_POSE;
    }
  }

  /** Called every frame: ages what is on the ground, notices a boss changing what it is doing, and throws dust and embers. */
  update(dt: number, enemies: EnemyState[], defOf: (id: string) => EnemyDefinition): void {
    this.clock += dt;
    for (const ring of this.rings) ring.age += dt;
    this.rings = this.rings.filter((ring) => !ringDone(ring));
    for (const crack of this.cracks) crack.age += dt;
    this.cracks = this.cracks.filter((crack) => crack.age < CRACK_LIFE);

    const seen = new Set<number>();
    for (const enemy of enemies) {
      const def = defOf(enemy.defId);
      const act = enemy.act;
      if (!def.boss || !act) continue;
      seen.add(enemy.id);
      this.noticeChange(enemy, def, this.modes.get(enemy.id), act.mode);
      this.modes.set(enemy.id, act.mode);
      if (act.mode === "charge") this.dustTrail(enemy, dt);
      if (act.mode !== "dormant") this.embersOff(enemy, def, dt);
    }
    for (const id of [...this.modes.keys()]) {
      if (seen.has(id)) continue;
      this.modes.delete(id);
      this.embers.delete(id);
      this.puffs.delete(id);
    }
  }

  /** The ground-shaking ring and the dust of a slam landing, and the cracks it leaves. `pos` and `radius` are the slam's own. */
  slam(pos: Vec, radius: number): void {
    this.rings.push(ring(pos, radius * 0.25, radius * 1.15, 0.4, 0, 0xffc890, 7));
    this.rings.push(ring(pos, radius * 0.1, radius * 0.9, 0.5, 0.08, 0xff6a5a, 4));
    this.throw(pos, dustRing(this.low() ? 12 : 28, radius, Math.random), 0.55, 0);
    this.cracks.push({ x: pos.x, y: pos.y, radius, seed: seedAt(pos), age: 0 });
    const cap = this.low() ? CRACK_CAP.low : CRACK_CAP.normal;
    if (this.cracks.length > cap) this.cracks.splice(0, this.cracks.length - cap);
  }

  /** It has just got angrier: a ring of heat goes out, and a second one in the last phase. */
  rage(pos: Vec, phase: number): void {
    this.rings.push(ring(pos, 20, 220, 0.7, 0, 0xff3b30, 8));
    if (phase >= 2) this.rings.push(ring(pos, 20, 300, 0.8, 0.15, 0xffb347, 6));
    for (let n = 0; n < (this.low() ? 8 : 18); n += 1) this.ember(pos, 2, 24);
  }

  /** It is dead: three rings one after another. */
  down(pos: Vec): void {
    this.rings.push(ring(pos, 20, 260, 0.8, 0, 0xffe9a8, 8));
    this.rings.push(ring(pos, 20, 260, 0.8, 0.18, 0xff8a3d, 6));
    this.rings.push(ring(pos, 20, 260, 0.8, 0.36, 0xb0262d, 4));
  }

  /** Cracks a slam has left, drawn flat on the ground under everyone. */
  drawGround(g: Phaser.GameObjects.Graphics): void {
    for (const crack of this.cracks) {
      const alpha = Math.min(1, (CRACK_LIFE - crack.age) / 1.5) * 0.85;
      const lines = cracks(crack.seed, 9, crack.radius, 1);
      g.lineStyle(4, 0x120d0a, alpha);
      for (const s of lines) g.lineBetween(crack.x + s.x1, crack.y + s.y1, crack.x + s.x2, crack.y + s.y2);
      g.lineStyle(1.5, 0x5a4630, alpha * 0.7);
      for (const s of lines) g.lineBetween(crack.x + s.x1, crack.y + s.y1, crack.x + s.x2, crack.y + s.y2);
    }
  }

  /** What shows over the ground: the rings, the arrows in a lunge's lane, the cracks opening under a slam, dizzy dots and the heat round an angry boss. */
  drawOver(fx: Phaser.GameObjects.Graphics, enemies: EnemyState[], defOf: (id: string) => EnemyDefinition): void {
    for (const r of this.rings) {
      const look = ringLook(r);
      if (!look) continue;
      fx.lineStyle(look.width, r.color, look.alpha * 0.9);
      fx.strokeCircle(r.x, r.y, look.radius);
    }
    for (const enemy of enemies) {
      const def = defOf(enemy.defId);
      const act = enemy.act;
      const traits = def.boss;
      if (!traits || !act || act.mode === "dormant") continue;
      const { x, y } = enemy.pos;
      if (act.mode === "windup") this.drawLane(fx, enemy, def, 1 - act.left / traits.windup);
      if (act.mode === "slam" && traits.slam) {
        const ready = Math.max(0, Math.min(1, 1 - act.left / traits.slam.windup));
        fx.lineStyle(2, 0xff8a6a, 0.45 + 0.4 * ready);
        for (const s of cracks(seedAt(enemy.pos), 9, act.slamRadius ?? traits.slam.radius, ready)) fx.lineBetween(x + s.x1, y + s.y1, x + s.x2, y + s.y2);
      }
      if (act.mode === "walk" && enemy.stagger > 0 && !this.options.reducedMotion()) this.drawDizzy(fx, enemy, def);
      if (act.phase >= 1) {
        const feet = this.feetOf(def);
        fx.lineStyle(2, EMBER[Math.min(2, act.phase)], 0.22 + 0.18 * Math.sin(this.clock * 5));
        fx.strokeEllipse(x, y + feet, (def.radius + 10) * 2, (def.radius + 10) * 0.9);
      }
    }
  }

  /** Arrows marching down the lane, faster the closer the lunge is. */
  private drawLane(fx: Phaser.GameObjects.Graphics, enemy: EnemyState, def: EnemyDefinition, ready: number): void {
    const traits = def.boss;
    const act = enemy.act;
    if (!traits || !act) return;
    const length = traits.chargeSpeed * (act.pounce ? (act.landIn ?? traits.chargeSeconds) : traits.chargeSeconds);
    const dx = Math.cos(act.heading);
    const dy = Math.sin(act.heading);
    const wing = (def.radius + 4) * 0.6;
    fx.lineStyle(3, 0xffc0b0, 0.45 + 0.4 * Math.max(0, Math.min(1, ready)));
    for (const at of chevrons(length, this.clock, 46, 110 + 160 * Math.max(0, ready))) {
      if (at < def.radius + 8) continue;
      const cx = enemy.pos.x + dx * at;
      const cy = enemy.pos.y + dy * at;
      const tipX = cx + dx * 9;
      const tipY = cy + dy * 9;
      fx.lineBetween(tipX, tipY, cx - dx * 9 - dy * wing, cy - dy * 9 + dx * wing);
      fx.lineBetween(tipX, tipY, cx - dx * 9 + dy * wing, cy - dy * 9 - dx * wing);
    }
  }

  /** A few dots circling over the head of a boss that has run out of breath. */
  private drawDizzy(fx: Phaser.GameObjects.Graphics, enemy: EnemyState, def: EnemyDefinition): void {
    // Above the head, whatever size it is drawn: the head's top is about 18 picture pixels over the middle of the body.
    const scale = LOOKS[def.id]?.scale ?? PEOPLE_SCALE;
    const top = enemy.pos.y - 18 * scale - 14;
    for (const dot of dizzyDots(this.clock, 4, def.radius * 0.9)) {
      const size = dot.front ? 4.5 : 3.2;
      // A dark edge so the dots show against a pale head.
      fx.fillStyle(0x16161c, dot.front ? 0.9 : 0.5);
      fx.fillCircle(enemy.pos.x + dot.x, top + dot.y, size + 1.6);
      fx.fillStyle(0xffe066, dot.front ? 1 : 0.7);
      fx.fillCircle(enemy.pos.x + dot.x, top + dot.y, size);
    }
  }

  /** A mode change that sets something off: waking, roaring, breaking into a run, and skidding to a stop. */
  private noticeChange(enemy: EnemyState, def: EnemyDefinition, before: string | undefined, now: string): void {
    if (before === undefined || before === now) return;
    const at = enemy.pos;
    const heading = enemy.act?.heading ?? enemy.facing;
    if (before === "dormant") {
      this.rings.push(ring(at, 20, 200, 0.6, 0, 0xb0262d, 7));
      this.throw(at, dustRing(this.low() ? 8 : 18, 120, Math.random), 0.55, this.feetOf(def) * 0.6);
    }
    if (now === "roar") {
      this.rings.push(ring(at, 20, 170, 0.6, 0, 0xe8d8c8, 5));
      this.rings.push(ring(at, 20, 170, 0.6, 0.35, 0xe8d8c8, 4));
    }
    if (before === "windup" && now === "charge") {
      this.rings.push(ring(at, 10, 60, 0.3, 0, 0xffc0a0, 4));
      this.throw(at, dustBehind(heading, this.low() ? 5 : 10, 170, Math.random), 0.5, this.feetOf(def));
    }
    if (before === "charge" && now !== "charge") {
      // Pulled up, or hit a wall: it skids and the dust rolls on past it.
      this.rings.push(ring(at, 10, 70, 0.35, 0, 0xd8c8b0, 3));
      this.throw(at, dustBehind(heading + Math.PI, this.low() ? 6 : 14, 130, Math.random), 0.55, this.feetOf(def));
    }
  }

  /** Puffs of dirt behind a run. */
  private dustTrail(enemy: EnemyState, dt: number): void {
    const owed = (this.puffs.get(enemy.id) ?? 0) + dt * (this.low() ? 30 : 70);
    const count = Math.floor(owed);
    this.puffs.set(enemy.id, owed - count);
    if (count <= 0) return;
    const heading = enemy.act?.heading ?? enemy.facing;
    const def = LOOKS[enemy.defId];
    this.throw(enemy.pos, dustBehind(heading, count, 90, Math.random), 0.45, FEET * ((def?.scale ?? PEOPLE_SCALE) / PEOPLE_SCALE));
  }

  /** Sparks coming off a boss that has been hurt enough to be angry. */
  private embersOff(enemy: EnemyState, def: EnemyDefinition, dt: number): void {
    const phase = enemy.act?.phase ?? 0;
    const rate = emberRate(phase) * (this.low() ? 0.5 : 1);
    if (rate <= 0) return;
    const owed = (this.embers.get(enemy.id) ?? 0) + dt * rate;
    const count = Math.floor(owed);
    this.embers.set(enemy.id, owed - count);
    for (let n = 0; n < count; n += 1) this.ember(enemy.pos, Math.min(2, phase), def.radius);
  }

  private ember(at: Vec, phase: number, spread: number): void {
    const colour = EMBER[Math.max(1, Math.min(2, phase))];
    this.options.emit(at.x + (Math.random() - 0.5) * spread * 1.6, at.y + (Math.random() - 0.3) * spread, (Math.random() - 0.5) * 30, -(40 + Math.random() * 50), 0.8, colour, 4 + Math.random() * 3);
  }

  private throw(at: Vec, specks: Speck[], life: number, drop: number): void {
    specks.forEach((speck, n) => this.options.emit(at.x, at.y + drop, speck.vx, speck.vy, life, n % 2 === 0 ? DUST : DUST_DARK, speck.size));
  }

  /** How far below its middle a boss's feet are, which grows with how big it is drawn. */
  private feetOf(def: EnemyDefinition): number {
    return FEET * ((LOOKS[def.id]?.scale ?? PEOPLE_SCALE) / PEOPLE_SCALE);
  }

  private low(): boolean {
    return this.options.lowQuality();
  }
}

function ring(at: Vec, from: number, to: number, life: number, delay: number, color: number, width: number): Ring {
  return { x: at.x, y: at.y, from, to, age: 0, life, delay, color, width };
}
