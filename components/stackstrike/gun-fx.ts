import type * as Phaser from "phaser";
import {
  addKick,
  debrisAlpha,
  dropMagazine,
  ejectCasing,
  NO_BRASS_GUNS,
  settleKick,
  SMOKE,
  smokePuffs,
  stepDebris,
  stepPuff,
  tracer,
  type Debris,
  type DebrisKind,
  type Puff,
  type TracerSegment,
} from "@/lib/stackstrike/gunfx";
import { GUN_ART, GUN_SCALE, gunPointAt, gunProjection, portAt } from "@/lib/stackstrike/people";
import { PUMP } from "@/lib/stackstrike/hold";
import { reloadTimeline } from "@/lib/stackstrike/reload";
import type { Vec } from "@/lib/stackstrike/types";

const FLASH: Record<string, string> = { pistol: "small", smg: "mid", shotgun: "big" };
const FLASH_SECONDS = 0.06;

const BRASS = 0xd6aa46;
const BRASS_LIT = 0xffe282;
const HULL = 0xba322c;
const STEEL = 0x444a58;
const STEEL_LIT = 0x686e7c;
const INK = 0x16161c;

export interface Holder {
  pos: Vec;
  aim: number;
  weaponId: string;
  /** False once a reload is cancelled, so its magazine is not dropped. */
  reloading: boolean;
  reloadDuration: number;
}

export class GunFx {
  private debris: Debris[] = [];
  private puffs: Puff[] = [];
  private shots = 0;
  private flashLeft = 0;
  private muzzle: Vec = { x: 0, y: 0 };
  private readonly image: Phaser.GameObjects.Image;
  readonly kick: Vec = { x: 0, y: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    flash: Phaser.GameObjects.Image,
    private readonly landed: (speed: number, kind: DebrisKind) => void,
    private readonly options: { lowQuality: () => boolean; reducedMotion: () => boolean; holder: () => Holder },
  ) {
    this.image = flash.setOrigin(0, 0.5).setVisible(false);
  }

  flashAt(): Vec | null {
    return this.flashLeft > 0 ? this.muzzle : null;
  }

  shot(): void {
    const { aim, weaponId } = this.options.holder();
    this.flashLeft = FLASH_SECONDS;
    this.shots += 1;
    if (!this.options.reducedMotion()) addKick(this.kick, aim, weaponId);
    if (NO_BRASS_GUNS.has(weaponId)) return;
    if (weaponId === "shotgun") {
      this.scene.time.delayedCall(((PUMP.from + PUMP.to) / 2 - 0.12) * 1000, () => this.eject("shell"));
      this.smoke(2);
      return;
    }
    this.eject("brass");
    const spec = SMOKE[weaponId] ?? SMOKE.pistol;
    if (this.shots % spec.every === 0) this.smoke(1);
  }

  reload(): void {
    const { weaponId, reloadDuration } = this.options.holder();
    if (weaponId === "shotgun" || NO_BRASS_GUNS.has(weaponId)) return;
    const line = reloadTimeline(weaponId, reloadDuration);
    this.scene.time.delayedCall(line.out * 1000, () => {
      const now = this.options.holder();
      if (!now.reloading) return;
      const grip = gunPointAt({ x: now.pos.x, y: now.pos.y }, now.aim, Math.cos(now.aim) < 0, now.weaponId, GUN_ART[now.weaponId]?.grip ?? { x: 0, y: 0 });
      this.add(dropMagazine(grip, now.aim, Math.random));
    });
  }

  private eject(kind: "brass" | "shell"): void {
    const { pos, aim, weaponId } = this.options.holder();
    this.add(ejectCasing(portAt(pos, aim, weaponId), aim, kind, Math.random));
  }

  private smoke(times: number): void {
    if (this.options.lowQuality()) return;
    const { aim, weaponId } = this.options.holder();
    for (let n = 0; n < times; n += 1) this.puffs.push(...smokePuffs(this.muzzle, aim, weaponId, Math.random));
    if (this.puffs.length > 36) this.puffs.splice(0, this.puffs.length - 36);
  }

  private add(piece: Debris): void {
    this.debris.push(piece);
    const cap = this.options.lowQuality() ? 14 : 44;
    if (this.debris.length > cap) this.debris.splice(0, this.debris.length - cap);
  }

  place(hand: Vec, rotation: number, flipped: boolean, weaponId: string): void {
    const art = GUN_ART[weaponId] ?? GUN_ART.pistol;
    this.muzzle = gunPointAt(hand, rotation, flipped, weaponId, art.muzzle);
    const size = FLASH[weaponId] ?? "small";
    if (this.flashLeft <= 0 || NO_BRASS_GUNS.has(weaponId)) {
      this.image.setVisible(false);
      return;
    }
    const frame = this.flashLeft > FLASH_SECONDS / 2 ? 0 : 1;
    const shown = gunProjection(rotation);
    this.image
      .setTexture(`flash-${size}-${frame}`)
      .setPosition(this.muzzle.x, this.muzzle.y)
      .setRotation(shown.angle)
      .setScale(GUN_SCALE * shown.length, flipped ? -GUN_SCALE : GUN_SCALE)
      .setAlpha(Math.min(1, this.flashLeft / 0.015))
      .setDepth(1e5 + 1)
      .setVisible(true);
  }

  update(dt: number): void {
    this.flashLeft = Math.max(0, this.flashLeft - dt);
    settleKick(this.kick, dt);
    for (const piece of this.debris) {
      const speed = stepDebris(piece, dt);
      if (speed !== null) this.landed(speed, piece.kind);
    }
    this.debris = this.debris.filter((piece) => debrisAlpha(piece) > 0);
    for (const puff of this.puffs) stepPuff(puff, dt);
    this.puffs = this.puffs.filter((puff) => puff.life > 0);
  }

  clear(): void {
    this.debris = [];
    this.puffs = [];
    this.kick.x = 0;
    this.kick.y = 0;
    this.flashLeft = 0;
    this.image.setVisible(false);
  }

  drawDebris(ground: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics): void {
    for (const piece of this.debris) {
      const g = piece.rest ? ground : air;
      const alpha = debrisAlpha(piece);
      if (!piece.rest) {
        g.fillStyle(0x000000, 0.22 * Math.max(0.2, 1 - piece.z / 60));
        g.fillRect(Math.round(piece.x - 2), Math.round(piece.y - 1), 4, 2);
      }
      g.save();
      g.translateCanvas(Math.round(piece.x), Math.round(piece.y - piece.z));
      g.rotateCanvas(piece.angle);
      if (piece.kind === "mag") {
        g.fillStyle(INK, alpha);
        g.fillRect(-4, -5, 8, 10);
        g.fillStyle(STEEL, alpha);
        g.fillRect(-3, -4, 6, 8);
        g.fillStyle(STEEL_LIT, alpha);
        g.fillRect(-3, -4, 2, 8);
      } else if (piece.kind === "shell") {
        g.fillStyle(INK, alpha);
        g.fillRect(-5, -2.5, 10, 5);
        g.fillStyle(HULL, alpha);
        g.fillRect(-4, -1.5, 6, 3);
        g.fillStyle(BRASS, alpha);
        g.fillRect(2, -1.5, 2, 3);
      } else {
        g.fillStyle(INK, alpha);
        g.fillRect(-3, -1.5, 6, 3);
        g.fillStyle(BRASS, alpha);
        g.fillRect(-2, -0.5, 4, 1.5);
        g.fillStyle(BRASS_LIT, alpha);
        g.fillRect(-2, -0.5, 2, 0.75);
      }
      g.restore();
    }
  }

  drawSmoke(g: Phaser.GameObjects.Graphics): void {
    for (const puff of this.puffs) {
      const fade = puff.life / puff.max;
      const size = Math.max(2, Math.round(puff.size / 2) * 2);
      g.fillStyle(0xd8d8dc, puff.alpha * fade * fade);
      g.fillRect(Math.round(puff.x / 2) * 2 - size / 2, Math.round(puff.y / 2) * 2 - size / 2, size, size);
    }
  }

  drawTracer(g: Phaser.GameObjects.Graphics, pos: Vec, vel: Vec, pellet: boolean, color: number): void {
    const parts: TracerSegment[] = tracer(pos, vel, pellet);
    for (const part of parts) {
      g.lineStyle(part.width, part.hot ? 0xfffbe6 : color, part.alpha * (part.hot ? 0.9 : 1));
      g.lineBetween(part.from.x, part.from.y, part.to.x, part.to.y);
    }
  }
}
