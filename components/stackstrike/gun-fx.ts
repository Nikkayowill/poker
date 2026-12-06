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

/** Which flash picture each gun uses. */
const FLASH: Record<string, string> = { pistol: "small", smg: "mid", shotgun: "big" };
/** Seconds the flash shows: a big frame, then a small one. */
const FLASH_SECONDS = 0.06;

const BRASS = 0xd6aa46;
const BRASS_LIT = 0xffe282;
const HULL = 0xba322c;
const STEEL = 0x444a58;
const STEEL_LIT = 0x686e7c;
const INK = 0x16161c;

/** What the player is doing with the gun, read when something happens. */
export interface Holder {
  pos: Vec;
  aim: number;
  weaponId: string;
  /** True while a reload is still going, so a magazine is not dropped from one that was cancelled. */
  reloading: boolean;
  /** Seconds a reload of this gun takes. */
  reloadDuration: number;
}

/**
 * Everything a gun throws off, drawn: the muzzle flash, smoke, spent cases, dropped magazines and the
 * bullets' streaks, plus the nudge the camera takes. The rules live in lib/stackstrike/gunfx.ts.
 */
export class GunFx {
  private debris: Debris[] = [];
  private puffs: Puff[] = [];
  private shots = 0;
  private flashLeft = 0;
  private flashFrame = 0;
  private muzzle: Vec = { x: 0, y: 0 };
  private readonly image: Phaser.GameObjects.Image;
  /** How far the camera is nudged, in world units. */
  readonly kick: Vec = { x: 0, y: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    flash: Phaser.GameObjects.Image,
    private readonly landed: (speed: number, kind: DebrisKind) => void,
    private readonly options: { lowQuality: () => boolean; reducedMotion: () => boolean; holder: () => Holder },
  ) {
    this.image = flash.setOrigin(0, 0.5).setVisible(false);
  }

  /** Where the muzzle flash is while it lasts, so the night can light the ground with it. */
  flashAt(): Vec | null {
    return this.flashLeft > 0 ? this.muzzle : null;
  }

  /** A shot has just left the gun. */
  shot(): void {
    const { aim, weaponId } = this.options.holder();
    this.flashLeft = FLASH_SECONDS;
    this.flashFrame = 0;
    this.shots += 1;
    if (!this.options.reducedMotion()) addKick(this.kick, aim, weaponId);
    // The light of the shot still lights the ground at night, but there is nothing to eject.
    if (NO_BRASS_GUNS.has(weaponId)) return;
    if (weaponId === "shotgun") {
      // The pump throws the hull out, a beat after the shot.
      this.scene.time.delayedCall(((PUMP.from + PUMP.to) / 2 - 0.12) * 1000, () => this.eject("shell"));
      this.smoke(2);
      return;
    }
    this.eject("brass");
    const spec = SMOKE[weaponId] ?? SMOKE.pistol;
    if (this.shots % spec.every === 0) this.smoke(1);
  }

  /** A reload has just started: the magazine drops out when the sound says it does. */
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

  /** Tells the effects where the gun is this frame (as posed), so the flash sits on the barrel and smoke starts there. */
  place(hand: Vec, rotation: number, flipped: boolean, weaponId: string): void {
    const art = GUN_ART[weaponId] ?? GUN_ART.pistol;
    this.muzzle = gunPointAt(hand, rotation, flipped, weaponId, art.muzzle);
    const size = FLASH[weaponId] ?? "small";
    if (this.flashLeft <= 0 || NO_BRASS_GUNS.has(weaponId)) {
      this.image.setVisible(false);
      return;
    }
    // A big frame for the first half, a small one for the rest, fading out at the end.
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

  /** Cases and magazines lying on the ground, on the ground layer, and the ones still in the air, over the people. */
  drawDebris(ground: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics): void {
    for (const piece of this.debris) {
      const g = piece.rest ? ground : air;
      const alpha = debrisAlpha(piece);
      if (!piece.rest) {
        // A shadow on the ground under it, smaller the higher it is.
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

  /** Smoke, drawn as squares snapped to a grid so it stays pixel art. */
  drawSmoke(g: Phaser.GameObjects.Graphics): void {
    for (const puff of this.puffs) {
      const fade = puff.life / puff.max;
      const size = Math.max(2, Math.round(puff.size / 2) * 2);
      g.fillStyle(0xd8d8dc, puff.alpha * fade * fade);
      g.fillRect(Math.round(puff.x / 2) * 2 - size / 2, Math.round(puff.y / 2) * 2 - size / 2, size, size);
    }
  }

  /** A bullet's streak: bright at the bullet, fading behind it, with a white-hot core. */
  drawTracer(g: Phaser.GameObjects.Graphics, pos: Vec, vel: Vec, pellet: boolean, color: number): void {
    const parts: TracerSegment[] = tracer(pos, vel, pellet);
    for (const part of parts) {
      g.lineStyle(part.width, part.hot ? 0xfffbe6 : color, part.alpha * (part.hot ? 0.9 : 1));
      g.lineBetween(part.from.x, part.from.y, part.to.x, part.to.y);
    }
  }
}
