import * as Phaser from "phaser";
import { GRENADES, PICKUPS } from "@/lib/stackdead/content";
import { beamReach } from "@/lib/stackdead/gunfx";
import { currentWeapon, enemyDef, fuseGuarded } from "@/lib/stackdead/sim";
import type { ProjectileState } from "@/lib/stackdead/types";
import { type Point, type SceneShared, DEPTH, PICKUP_COLORS, reducedMotion } from "./shared";

const FLAME_SCALE = { from: 0.6, to: 2.5 };
const FLAME_FLICKER = 14;

function drawDangerLane(fx: Phaser.GameObjects.Graphics, from: Point, heading: number, length: number, half: number, ready: number, fill: number, edge: number): void {
  const dx = Math.cos(heading);
  const dy = Math.sin(heading);
  const corner = (along: number, side: number) => new Phaser.Geom.Point(from.x + dx * along - dy * side, from.y + dy * along + dx * side);
  const lane = [corner(0, half), corner(0, -half), corner(length, -half), corner(length, half)];
  fx.fillStyle(0xff2a1f, fill + 0.3 * ready).fillPoints(lane, true);
  fx.lineStyle(2, 0xff6a5a, edge + 0.4 * ready).strokePoints(lane, true);
}

function drawDangerRing(fx: Phaser.GameObjects.Graphics, x: number, y: number, radius: number, ready: number, fill: number, fillGain: number, edge: number): void {
  fx.fillStyle(0xff2a1f, fill + fillGain * ready).fillCircle(x, y, radius);
  fx.lineStyle(3, 0xff6a5a, edge + 0.4 * ready).strokeCircle(x, y, radius);
}

/**
 * Redraws, every frame, everything that is drawn with shapes: pickups, shots, grenades, spit, puddles and the
 * warnings before a zombie's move. Sprites are elsewhere (world-view, people-view).
 */
export class WorldPainter {
  private readonly world: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private flameImages: Phaser.GameObjects.Image[] = [];
  private sparkWait = 0;

  constructor(private readonly scene: SceneShared) {
    this.world = scene.add.graphics().setDepth(DEPTH.flat);
    this.fx = scene.add.graphics().setDepth(DEPTH.effects);
    scene.worldLayer.add([this.world, this.fx]);
  }

  draw(): void {
    const g = this.world;
    const { projectiles } = this.scene.sim;
    const player = this.scene.me;
    g.clear();

    this.scene.effects.drawStains(g);
    this.scene.bossFx.drawGround(g);
    this.drawPickups(g);
    this.drawFinds(g);

    const fx = this.fx;
    fx.clear();
    this.scene.gunFx.drawDebris(g, fx);
    this.scene.gunFx.drawSmoke(fx);
    if (this.scene.sim.instaLeft > 0) {
      fx.lineStyle(3, PICKUP_COLORS.instakill, 0.5 + 0.35 * Math.sin(this.scene.time.now / 110) ** 2);
      fx.strokeCircle(player.pos.x, player.pos.y + 6, player.radius + 11);
    }

    const pellets = currentWeapon(this.scene.me).pellets > 1;
    for (const shot of projectiles) this.drawShot(fx, shot, pellets);
    this.drawFlames(projectiles);
    this.drawGrenades(fx);
    this.drawSpits(fx);

    this.scene.effects.drawSparks(fx);

    this.drawPuddles(fx);
    this.drawEnemies(fx);
    this.scene.bossFx.drawOver(fx, this.scene.sim.enemies, enemyDef);
    this.scene.personFx.drawOver(fx, this.scene.sim.enemies, enemyDef, this.scene.sim.players);
    this.scene.people.drawTeam(fx);
  }

  private drawPickups(g: Phaser.GameObjects.Graphics): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.scene.time.now / 220);
    for (const pickup of this.scene.sim.pickups) {
      if (pickup.left < 8 && Math.floor(pickup.left * (pickup.left < 3 ? 8 : 4)) % 2 === 0) continue;
      const color = PICKUP_COLORS[pickup.kind];
      const { x, y } = pickup.pos;
      g.fillStyle(color, 0.16 + 0.12 * pulse);
      g.fillCircle(x, y, PICKUPS.radius * 2.2);
      g.fillStyle(color, 0.95);
      g.fillCircle(x, y, PICKUPS.radius * 0.7);
      g.lineStyle(2, 0xffffff, 0.9);
      g.strokeCircle(x, y, PICKUPS.radius * 0.7);
      g.lineStyle(3, 0xffffff, 0.8);
      g.beginPath();
      g.arc(x, y, PICKUPS.radius * 0.95, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, pickup.left / PICKUPS.life), false);
      g.strokePath();
      g.fillStyle(0x10141a, 1);
      const r = PICKUPS.radius * 0.38;
      if (pickup.kind === "instakill") {
        g.fillCircle(x - r * 0.5, y - r * 0.2, r * 0.32);
        g.fillCircle(x + r * 0.5, y - r * 0.2, r * 0.32);
        g.fillRect(x - r * 0.55, y + r * 0.35, r * 1.1, r * 0.5);
      } else if (pickup.kind === "nuke") {
        g.fillCircle(x, y, r * 0.35);
        for (const a of [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]) {
          g.fillTriangle(x + Math.cos(a - 0.5) * r * 1.1, y + Math.sin(a - 0.5) * r * 1.1, x + Math.cos(a + 0.5) * r * 1.1, y + Math.sin(a + 0.5) * r * 1.1, x, y);
        }
      } else if (pickup.kind === "double") {
        g.fillRect(x - r, y - r * 0.9, r * 2, r * 0.6);
        g.fillRect(x - r, y + r * 0.3, r * 2, r * 0.6);
      } else if (pickup.kind === "maxammo") {
        for (const dx of [-0.8, 0, 0.8]) {
          g.fillRect(x + dx * r - r * 0.25, y - r * 0.5, r * 0.5, r * 1.3);
          g.fillCircle(x + dx * r, y - r * 0.5, r * 0.25);
        }
      } else {
        g.fillRect(x - r, y - r * 0.5, r * 2, r);
        g.fillStyle(color, 1);
        g.fillCircle(x - r * 0.6, y, r * 0.15);
        g.fillCircle(x + r * 0.6, y, r * 0.15);
      }
    }
  }

  private drawFinds(g: Phaser.GameObjects.Graphics): void {
    const { arena, logs, egg } = this.scene.sim;
    const pulse = 0.5 + 0.5 * Math.sin(this.scene.time.now / 300);
    for (const log of arena.logs ?? []) {
      const read = logs.includes(log.id);
      const { x, y } = log.pos;
      if (!read) {
        g.fillStyle(0xfff2c2, 0.1 + 0.1 * pulse);
        g.fillCircle(x, y, 26);
      }
      g.fillStyle(read ? 0xb9b39a : 0xf3ecd4, 1);
      g.fillRect(x - 7, y - 9, 14, 18);
      g.lineStyle(1, 0x3b3626, 1);
      g.strokeRect(x - 7, y - 9, 14, 18);
      g.lineStyle(1, 0x6b6450, 1);
      for (const dy of [-4, 0, 4]) g.lineBetween(x - 4, y + dy, x + 4, y + dy);
    }
    for (const fuse of arena.egg?.fuses ?? []) {
      if (egg.fuses.includes(fuse.id) || fuseGuarded(this.scene.sim, fuse.id)) continue;
      const { x, y } = fuse.pos;
      g.fillStyle(0xffe066, 0.12 + 0.14 * pulse);
      g.fillCircle(x, y, 30);
      g.fillStyle(0xd8d8d8, 1);
      g.fillRoundedRect(x - 4, y - 9, 8, 18, 2);
      g.fillStyle(0xffe066, 1);
      g.fillRect(x - 4, y - 9, 8, 4);
      g.fillRect(x - 4, y + 5, 8, 4);
      g.lineStyle(1, 0x2a2a2a, 1);
      g.strokeRoundedRect(x - 4, y - 9, 8, 18, 2);
    }
  }

  private drawShot(fx: Phaser.GameObjects.Graphics, shot: ProjectileState, pellets: boolean): void {
    const speed = Math.hypot(shot.vel.x, shot.vel.y) || 1;
    const ux = shot.vel.x / speed;
    const uy = shot.vel.y / speed;
    switch (shot.shape) {
      case "wave": {
        const angle = Math.atan2(uy, ux);
        const width = 0.7 + shot.travelled / 500;
        for (const [reach, alpha, thick] of [[24, 0.4, 14], [17, 0.8, 8], [10, 1, 3]] as const) {
          fx.lineStyle(thick, shot.tint, alpha);
          fx.beginPath();
          fx.arc(shot.pos.x - ux * (22 - reach), shot.pos.y - uy * (22 - reach), reach + shot.travelled * 0.04, angle - width, angle + width);
          fx.strokePath();
        }
        return;
      }
      case "beam": {
        const reach = beamReach(shot.travelled);
        const tail = { x: shot.pos.x - ux * reach, y: shot.pos.y - uy * reach };
        fx.lineStyle(26, 0xff6a10, 0.22);
        fx.lineBetween(tail.x, tail.y, shot.pos.x, shot.pos.y);
        fx.lineStyle(15, shot.tint, 1);
        fx.lineBetween(tail.x, tail.y, shot.pos.x, shot.pos.y);
        fx.lineStyle(7, 0xffffff, 1);
        fx.lineBetween(tail.x, tail.y, shot.pos.x, shot.pos.y);
        if (shot.travelled < 60) {
          fx.fillStyle(shot.tint, 0.9);
          fx.fillCircle(tail.x, tail.y, 11);
          fx.fillStyle(0xffffff, 1);
          fx.fillCircle(tail.x, tail.y, 6);
        }
        return;
      }
      case "flame":
        return;
      case "ice": {
        fx.lineStyle(3, shot.tint, 0.5);
        fx.lineBetween(shot.pos.x - ux * 30, shot.pos.y - uy * 30, shot.pos.x, shot.pos.y);
        fx.fillStyle(0xe8fbff, 1);
        fx.fillTriangle(shot.pos.x + ux * 8, shot.pos.y + uy * 8, shot.pos.x - ux * 4 - uy * 4, shot.pos.y - uy * 4 + ux * 4, shot.pos.x - ux * 4 + uy * 4, shot.pos.y - uy * 4 - ux * 4);
        return;
      }
      default:
        this.scene.gunFx.drawTracer(fx, shot.pos, shot.vel, pellets, shot.tint);
    }
  }

  private drawFlames(projectiles: readonly ProjectileState[]): void {
    const now = this.scene.time.now / 1000;
    let used = 0;
    const flames = projectiles.filter((shot) => shot.shape === "flame");
    for (const shot of flames) {
      let image = this.flameImages[used];
      if (!image) {
        image = this.scene.add.image(0, 0, "flame-0").setOrigin(0.1, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.effects - 1);
        this.scene.worldLayer.add(image);
        this.flameImages.push(image);
      }
      used += 1;
      const age = Math.min(1, shot.travelled / shot.maxRange);
      const heading = Math.atan2(shot.vel.y, shot.vel.x) + Math.sin(now * 17 + shot.id * 1.7) * 0.14 * age;
      const grow = FLAME_SCALE.from + (FLAME_SCALE.to - FLAME_SCALE.from) * Math.sqrt(age);
      const tint = age < 0.35 ? 0xffffff : age < 0.65 ? 0xffc890 : 0xd8603c;
      image
        .setTexture(`flame-${(Math.floor(now * FLAME_FLICKER) + shot.id) % 4}`)
        .setPosition(shot.pos.x, shot.pos.y)
        .setRotation(heading)
        .setScale(grow, grow * (shot.id % 2 === 0 ? 1 : -1))
        .setTint(tint)
        .setAlpha(Math.min(1, age / 0.08 + 0.35) * (1 - age) ** 0.7)
        .setVisible(true);
    }
    for (let n = used; n < this.flameImages.length; n += 1) this.flameImages[n].setVisible(false);
    this.sparkWait -= this.scene.game.loop.delta / 1000;
    if (this.sparkWait <= 0 && flames.length > 0 && !this.scene.lowQuality && !reducedMotion()) {
      const shot = flames[Math.floor(Math.random() * flames.length)];
      this.scene.effects.burst(shot.pos.x, shot.pos.y, 1, shot.travelled / shot.maxRange < 0.6 ? 0xffb040 : 0x6a5a52, 70, 0.4);
      this.sparkWait = 0.04;
    }
  }

  private drawGrenades(fx: Phaser.GameObjects.Graphics): void {
    for (const grenade of this.scene.sim.grenades) {
      const { x, y } = grenade.pos;
      const r = GRENADES.radius * 1.5;
      fx.fillStyle(0x000000, 0.3);
      fx.fillEllipse(x, y + r * 0.9, r * 2.2, r * 0.9);
      const warning = grenade.fuse < 0.7;
      const blink = warning && Math.floor(grenade.fuse * 10) % 2 === 0;
      fx.fillStyle(blink ? 0xff5a4a : 0x6f8a3c, 1);
      fx.fillCircle(x, y, r);
      fx.fillStyle(blink ? 0xffb0a0 : 0xa9c76a, 0.9);
      fx.fillCircle(x - r * 0.3, y - r * 0.35, r * 0.4);
      fx.lineStyle(2, 0x2a3414, 1);
      fx.lineBetween(x, y, x + Math.cos(grenade.spin) * r * 1.25, y + Math.sin(grenade.spin) * r * 1.25);
      fx.lineStyle(1.5, 0x1a2008, 1);
      fx.strokeCircle(x, y, r);
      if (warning) {
        const closing = 1 - grenade.fuse / 0.7;
        fx.fillStyle(0xff5a4a, 0.06 + 0.1 * closing);
        fx.fillCircle(x, y, GRENADES.blastRadius);
        fx.lineStyle(3, 0xff5a4a, 0.4 + 0.45 * closing);
        fx.strokeCircle(x, y, GRENADES.blastRadius);
      }
    }
  }

  private drawSpits(fx: Phaser.GameObjects.Graphics): void {
    for (const enemy of this.scene.sim.enemies) {
      const wind = enemy.spitWind ?? 0;
      const spit = enemyDef(enemy.defId).spit;
      if (wind <= 0 || !spit) continue;
      const ready = 1 - wind / spit.windup;
      const reach = spit.range;
      const ex = enemy.pos.x + Math.cos(enemy.facing) * reach;
      const ey = enemy.pos.y + Math.sin(enemy.facing) * reach;
      fx.lineStyle(spit.radius * 2.4, 0xb6ff5a, 0.1 + 0.18 * ready);
      fx.lineBetween(enemy.pos.x, enemy.pos.y, ex, ey);
      fx.lineStyle(2.5, 0xd9ff8a, 0.3 + 0.55 * ready);
      fx.lineBetween(enemy.pos.x, enemy.pos.y, ex, ey);
      fx.fillStyle(0xb6ff5a, 0.5);
      fx.fillCircle(enemy.pos.x + Math.cos(enemy.facing) * 14, enemy.pos.y + Math.sin(enemy.facing) * 14, 3 + 5 * ready);
    }
    for (const glob of this.scene.sim.spits) {
      const heading = Math.atan2(glob.vel.y, glob.vel.x);
      fx.fillStyle(0x6fa83a, 0.3);
      fx.fillCircle(glob.pos.x - Math.cos(heading) * 14, glob.pos.y - Math.sin(heading) * 14, glob.radius * 0.9);
      fx.fillCircle(glob.pos.x - Math.cos(heading) * 7, glob.pos.y - Math.sin(heading) * 7, glob.radius * 1.2);
      fx.fillStyle(0xb6ff5a, 0.4);
      fx.fillCircle(glob.pos.x, glob.pos.y, glob.radius * 2.2);
      fx.fillStyle(0xd9ff8a, 1);
      fx.fillCircle(glob.pos.x, glob.pos.y, glob.radius * 1.3);
      fx.lineStyle(2, 0x3f6a14, 1);
      fx.strokeCircle(glob.pos.x, glob.pos.y, glob.radius * 1.3);
    }
  }

  private drawPuddles(fx: Phaser.GameObjects.Graphics): void {
    for (const puddle of this.scene.sim.puddles ?? []) {
      const fade = Math.min(1, puddle.left / 1.5);
      fx.fillStyle(0x6fc23a, 0.3 * fade);
      fx.fillCircle(puddle.pos.x, puddle.pos.y, puddle.radius);
      fx.lineStyle(2, 0xb6ff6a, 0.55 * fade);
      fx.strokeCircle(puddle.pos.x, puddle.pos.y, puddle.radius);
    }
  }

  /** What a zombie is about to do (charge lanes, slam rings), its shield, and its health bar if it is a big one. */
  private drawEnemies(fx: Phaser.GameObjects.Graphics): void {
    const player = this.scene.me;
    for (const enemy of this.scene.sim.enemies) {
      const def = enemyDef(enemy.defId);
      const { x, y } = enemy.pos;
      if (def.burst && Math.hypot(x - player.pos.x, y - player.pos.y) < def.burst.radius * 3) {
        fx.lineStyle(2, 0xd2f06a, 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(this.scene.time.now / 220)));
        fx.strokeCircle(x, y, def.burst.radius);
      }
      if (def.boss && enemy.act?.mode === "windup") {
        const { heading, phase, pounce } = enemy.act;
        const length = def.boss.chargeSpeed * ((pounce ? enemy.act.landIn : undefined) ?? def.boss.chargeSeconds);
        const ready = 1 - enemy.act.left / def.boss.windup;
        drawDangerLane(fx, enemy.pos, heading, length, def.radius + 4, ready, 0.28, 0.55);
        if (def.boss.pounce && pounce) drawDangerRing(fx, x + Math.cos(heading) * length, y + Math.sin(heading) * length, def.boss.pounce.radius * (1 + 0.2 * phase), ready, 0.12, 0.2, 0.5);
      }
      if (def.boss?.quake && enemy.act?.mode === "slam") {
        const outer = enemy.act.echoOuter ?? def.boss.quake.outer * (1 + 0.2 * enemy.act.phase);
        const soon = enemy.act.echoIn === undefined ? 0.35 : 0.55 + 0.4 * (1 - enemy.act.echoIn / def.boss.quake.echo);
        fx.lineStyle(3, 0xff9a5a, soon);
        fx.strokeCircle(x, y, outer);
      }
      if (def.boss?.slam && enemy.act?.mode === "slam") {
        const radius = enemy.act.slamRadius ?? def.boss.slam.radius;
        // Past 1 once the first ring has landed and a quake is waiting on its echo: the ring stays full, it does not grow.
        const ready = Math.max(0, Math.min(1, 1 - enemy.act.left / def.boss.slam.windup));
        drawDangerRing(fx, x, y, radius, ready, 0.2, 0.28, 0.55);
        fx.strokeCircle(x, y, radius * ready);
      }
      if (enemy.move?.mode === "wind") {
        if (def.leap) {
          drawDangerLane(fx, enemy.pos, enemy.move.heading, def.leap.speed * def.leap.seconds, def.radius + 3, 1 - enemy.move.left / def.leap.windup, 0.2, 0.5);
        } else if (def.stomp) {
          const ready = 1 - enemy.move.left / def.stomp.windup;
          drawDangerRing(fx, x, y, def.stomp.radius, ready, 0.18, 0.28, 0.5);
          fx.strokeCircle(x, y, def.stomp.radius * ready);
        } else if (def.scream) {
          const ready = 1 - enemy.move.left / def.scream.windup;
          fx.lineStyle(3, 0xe9a8ff, 0.35 + 0.4 * ready);
          fx.strokeCircle(x, y, def.scream.radius * ready);
        }
      }
      if (def.shield) {
        fx.lineStyle(3, 0xbfe0ff, 0.85);
        fx.beginPath();
        fx.arc(x, y, def.radius + 5, enemy.facing - def.shield.arc, enemy.facing + def.shield.arc);
        fx.strokePath();
      }
      if (def.boss) continue;
      if ((def.id === "armored" || def.id === "brute" || enemy.maxHealth >= 900) && enemy.health < enemy.maxHealth) {
        const w = def.radius * 2.4;
        const top = y - def.radius - 34;
        fx.fillStyle(0x000000, 0.7);
        fx.fillRect(x - w / 2 - 1, top, w + 2, 6);
        fx.fillStyle(0xff6b6b, 1);
        fx.fillRect(x - w / 2, top + 1, w * (enemy.health / enemy.maxHealth), 4);
      }
    }
  }
}
