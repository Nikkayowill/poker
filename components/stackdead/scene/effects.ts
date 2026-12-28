import * as Phaser from "phaser";
import { spray } from "@/lib/stackdead/hitfx";
import type { Point, SceneShared } from "./shared";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: number;
  size: number;
}

interface Splat {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: number;
  alpha: number;
}

/** Short-lived things with no game meaning: particles, hit crosses, blood splats and drops. */
export class Effects {
  private particles: Particle[] = [];
  private hitMarks: Omit<Particle, "vx" | "vy">[] = [];
  private splats: Splat[] = [];
  private drops: Splat[] = [];

  constructor(private readonly scene: SceneShared) {}

  burst(x: number, y: number, count: number, color: number, speed: number, life: number): void {
    for (let n = 0; n < count; n += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.4 + Math.random() * 0.6);
      this.addParticle({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity, life, max: life, color, size: 2 + Math.random() * 2 });
    }
  }

  sprayAt(at: Point, angle: number, count: number, color: number, speed: number, life: number, bigger = 1): void {
    const flecks = spray(angle, this.scene.lowQuality ? Math.ceil(count / 2) : count, speed, Math.random, bigger);
    for (const fleck of flecks) this.addParticle({ x: at.x, y: at.y, vx: fleck.vx, vy: fleck.vy, life, max: life, color, size: fleck.size });
  }

  addParticle(particle: Particle): void {
    this.particles.push(particle);
    const cap = this.scene.lowQuality ? 120 : 400;
    if (this.particles.length > cap) this.particles.splice(0, this.particles.length - cap);
  }

  addSplat(x: number, y: number, r: number, color: number, alpha: number, life: number): void {
    this.splats.push({ x, y, r, life, max: life, color, alpha });
    if (this.splats.length > 70) this.splats.splice(0, this.splats.length - 70);
  }

  addDrop(x: number, y: number, r: number, color: number): void {
    this.drops.push({ x, y, r, life: 9, max: 9, color, alpha: 0.5 });
    if (this.drops.length > 50) this.drops.splice(0, this.drops.length - 50);
  }

  markHit(at: Point, color: number, size: number, life: number): void {
    if (this.hitMarks.length >= 24) this.hitMarks.shift();
    this.hitMarks.push({ x: at.x, y: at.y, life, max: life, color, size });
  }

  update(dt: number): void {
    for (const mark of this.hitMarks) mark.life -= dt;
    this.hitMarks = this.hitMarks.filter((mark) => mark.life > 0);
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
    for (const splat of this.splats) splat.life -= dt;
    this.splats = this.splats.filter((splat) => splat.life > 0);
    for (const drop of this.drops) drop.life -= dt;
    this.drops = this.drops.filter((drop) => drop.life > 0);
  }

  clear(): void {
    this.particles = [];
    this.hitMarks = [];
    this.splats = [];
    this.drops = [];
  }

  /** Blood and scorch on the ground, under everything that stands. */
  drawStains(g: Phaser.GameObjects.Graphics): void {
    for (const list of [this.splats, this.drops]) {
      for (const splat of list) {
        const fade = splat.life / splat.max;
        g.fillStyle(splat.color, splat.alpha * Math.min(1, fade * 1.6));
        g.fillCircle(splat.x, splat.y, splat.r);
        g.fillCircle(splat.x + splat.r * 0.7, splat.y - splat.r * 0.3, splat.r * 0.45);
        g.fillCircle(splat.x - splat.r * 0.5, splat.y + splat.r * 0.6, splat.r * 0.35);
      }
    }
  }

  /** Hit crosses and particles, over everything. */
  drawSparks(fx: Phaser.GameObjects.Graphics): void {
    for (const mark of this.hitMarks) {
      const reach = mark.size * (1.4 - 0.4 * (mark.life / mark.max));
      fx.lineStyle(2, mark.color, Math.min(1, (mark.life / mark.max) * 1.4));
      fx.lineBetween(mark.x - reach, mark.y - reach, mark.x + reach, mark.y + reach);
      fx.lineBetween(mark.x - reach, mark.y + reach, mark.x + reach, mark.y - reach);
    }

    for (const particle of this.particles) {
      fx.fillStyle(particle.color, particle.life / particle.max);
      fx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
  }
}
