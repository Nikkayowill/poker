import * as Phaser from "phaser";
import { REVIVE } from "@/lib/stackdead/content";
import { CORPSE_CAP, corpsePose, fallSide, hitSquash } from "@/lib/stackdead/hitfx";
import { holdPose } from "@/lib/stackdead/hold";
import { BODY_ORIGIN, FEET, FRAME, frameFor, facingFor, GUN_ART, GUN_SCALE, gunHidden, gunProjection, HEAD_ROWS, holdAt, LOOKS, PEOPLE_SCALE, sheetFor, STRIDE_PER_FRAME, SURVIVOR } from "@/lib/stackdead/people";
import { blend, stridesCrossed } from "@/lib/stackdead/personfx";
import { currentWeapon, ENEMY_HURT_FLASH, enemyDef, isDown, nearestPlayer } from "@/lib/stackdead/sim";
import type { EnemyState, PlayerState } from "@/lib/stackdead/types";
import { HUD_FONT, HUD_WEIGHT, INK } from "../hud-style";
import { PlayerArms } from "../player-arms";
import { type Point, type SceneShared, DEPTH, TEAM_COLORS } from "./shared";

/** By rage phase. */
const BOSS_TINTS: Record<string, number[]> = { butcher: [0xe0b070, 0xffa070], drover: [0x9fc8ff, 0xff9a8a], mayor: [0xb98cff, 0xd88aff, 0xff7ae0], foreman: [0xff7a66, 0xff6050, 0xff4a3a] };
const KIND_TINTS: Record<string, number> = { leaper: 0xffb870, brute: 0xc9a6a0, shielder: 0x9fb4d8, screamer: 0xe9a8ff, rotter: 0x8cd45a, bloater: 0xe2ffb4, spitter: 0x9dffb8 };

interface Rig {
  sprite: Phaser.GameObjects.Image;
  gun: Phaser.GameObjects.Image;
  arms: PlayerArms;
  head: Phaser.GameObjects.Image;
  tag: Phaser.GameObjects.Text;
  strideAt: Point | null;
  walked: number;
  lastWeapon: number;
  swapAt: number;
}

interface Corpse {
  image: Phaser.GameObjects.Image;
  age: number;
  side: 1 | -1;
}

interface EnemySprite {
  body: Phaser.GameObjects.Image;
  last: Point;
  walked: number;
}

/** Everyone on two legs: the survivors, the zombies, their shadows, name tags, health bars and corpses. */
export class PeopleView {
  private rigs = new Map<number, Rig>();
  private enemySprites = new Map<number, EnemySprite>();
  private corpses: Corpse[] = [];
  private readonly shadowGfx: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: SceneShared) {
    this.shadowGfx = scene.add.graphics().setDepth(DEPTH.decals + 2);
    scene.worldLayer.add(this.shadowGfx);
  }

  clear(): void {
    for (const sprite of this.enemySprites.values()) sprite.body.destroy();
    this.enemySprites.clear();
    for (const corpse of this.corpses) corpse.image.destroy();
    this.corpses = [];
    for (const rig of this.rigs.values()) rig.strideAt = null;
  }

  sync(): void {
    const { enemies } = this.scene.sim;
    const player = this.scene.me;
    const shadows = this.shadowGfx;
    shadows.clear();
    shadows.fillStyle(0x000000, 0.3);

    for (const player of this.scene.sim.players) this.drawRig(this.rigFor(player.id), player, player.id === this.scene.localPlayer);

    for (const enemy of enemies) {
      let sprite = this.enemySprites.get(enemy.id);
      if (!sprite) {
        const body = this.scene.add.image(0, 0, `sheet-${sheetFor(enemy.defId, enemy.id)}`, 0).setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y);
        this.scene.worldLayer.add(body);
        sprite = { body, last: { ...enemy.pos }, walked: enemy.id * 13 };
        this.enemySprites.set(enemy.id, sprite);
      }
      const moved = Math.hypot(enemy.pos.x - sprite.last.x, enemy.pos.y - sprite.last.y);
      sprite.last = { ...enemy.pos };
      sprite.walked += moved;
      const scale = LOOKS[enemy.defId]?.scale ?? PEOPLE_SCALE;
      const def = enemyDef(enemy.defId);
      const moving = moved > 0.05 && !enemy.breaching;
      const squash = def.boss ? { x: 1, y: 1 } : hitSquash(enemy.hurt, ENEMY_HURT_FLASH);
      const pose = this.scene.bossFx.poseFor(enemy, def);
      const look = blend(this.scene.personFx.zombieLook(enemy, def, sprite.walked, moving, (nearestPlayer(this.scene.sim, enemy.pos) ?? player).pos), { x: pose.x, y: pose.y, dx: pose.dx, dy: pose.dy, tilt: 0, alpha: 1 });
      sprite.body
        .setFrame(frameFor(facingFor(enemy.facing), sprite.walked, moving))
        .setPosition(enemy.pos.x + look.dx, enemy.pos.y + look.dy)
        .setScale(scale * squash.x * look.x, scale * squash.y * look.y)
        .setRotation(look.tilt)
        .setAlpha(look.alpha)
        .setDepth(enemy.pos.y + FEET * (scale / PEOPLE_SCALE));
      const strikeTint = this.scene.personFx.strikeTint(enemy, def);
      const tint = this.enemyTint(enemy, strikeTint);
      if (enemy.hurt > 0) sprite.body.setTintFill(0xffffff);
      else if (tint === undefined) sprite.body.clearTint();
      else sprite.body.setTint(tint);
      shadows.fillEllipse(enemy.pos.x, enemy.pos.y + FEET * (scale / PEOPLE_SCALE) - 2, 30 * (scale / PEOPLE_SCALE), 11 * (scale / PEOPLE_SCALE));
    }

    const alive = new Set(enemies.map((enemy) => enemy.id));
    for (const [id, sprite] of this.enemySprites) {
      if (alive.has(id)) continue;
      sprite.body.destroy();
      this.enemySprites.delete(id);
    }
  }

  private enemyTint(enemy: EnemyState, strikeTint: number | null): number | undefined {
    const blink = (period: number, on: number, off: number, shift = 0): number => (Math.sin(this.scene.time.now / period + shift) > 0 ? on : off);
    if (enemy.frozen) return 0x9fe0ff;
    if (enemy.burning) return blink(60, 0xff8a3a, 0xffc060, enemy.id);
    if (strikeTint !== null) return strikeTint;
    if (enemy.act?.mode === "windup") return blink(45, 0xff3b30, 0xffd0c8);
    if (enemy.act?.mode === "roar") return 0xffa07a;
    if (enemy.act?.mode === "dormant") return 0x6a4a48;
    const phases = BOSS_TINTS[enemy.defId];
    if (phases) return phases[Math.min(phases.length - 1, enemy.act?.phase ?? 0)];
    if (enemy.move?.mode === "wind") return blink(45, 0xff3b30, 0xffd0c8);
    if (enemy.haste) return 0xffe27a;
    if (enemy.defId === "spitter" && enemy.spitWind) return blink(50, 0xf6ff8c, 0x9dffb8);
    return KIND_TINTS[enemy.defId];
  }

  private rigFor(id: number): Rig {
    const found = this.rigs.get(id);
    if (found) return found;
    const sprite = this.scene.add.image(0, 0, `sheet-${SURVIVOR}`, 0).setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y);
    const gun = this.scene.add.image(0, 0, "gun-pistol");
    const head = this.scene.add.image(0, 0, `sheet-${SURVIVOR}`, 0).setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y).setVisible(false);
    const tag = this.scene.add
      .text(0, 0, "", { fontFamily: HUD_FONT, fontStyle: HUD_WEIGHT, fontSize: "11px", align: "center", color: TEAM_COLORS[id % TEAM_COLORS.length], stroke: INK.stroke, strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(9000);
    this.scene.worldLayer.add([sprite, gun, head, tag]);
    const rig: Rig = { sprite, gun, arms: new PlayerArms(this.scene, this.scene.worldLayer), head, tag, strideAt: null, walked: 0, lastWeapon: this.scene.sim.players[id]?.weaponIndex ?? 0, swapAt: -1e9 };
    this.rigs.set(id, rig);
    return rig;
  }

  private drawRig(rig: Rig, player: PlayerState, local: boolean): void {
    const shadows = this.shadowGfx;
    if (player.out) {
      for (const part of [rig.sprite, rig.gun, rig.head, rig.tag]) part.setVisible(false);
      rig.arms.setVisible(false);
      rig.strideAt = null;
      return;
    }
    const down = isDown(player);
    rig.sprite.setVisible(true);
    rig.arms.setVisible(!down);

    const stepX = rig.strideAt ? player.pos.x - rig.strideAt.x : 0;
    const stepY = rig.strideAt ? player.pos.y - rig.strideAt.y : 0;
    const moved = Math.hypot(stepX, stepY);
    rig.strideAt = { ...player.pos };
    const walkedBefore = rig.walked;
    rig.walked += moved;
    if (!down && moved > 0.2 && stridesCrossed(walkedBefore, rig.walked, STRIDE_PER_FRAME) > 0) this.scene.personFx.footDust({ x: player.pos.x, y: player.pos.y + FEET - 2 }, Math.atan2(stepY, stepX));
    const look = this.scene.personFx.playerLook(player, rig.walked, local);
    const depth = player.pos.y + FEET;
    const lying = (Math.cos(player.aim) >= 0 ? -1 : 1) * (Math.PI / 2);
    rig.sprite
      .setFrame(frameFor(facingFor(player.aim), rig.walked, player.moving && !down))
      .setPosition(player.pos.x + (down ? 0 : look.dx), player.pos.y + (down ? 0 : look.dy))
      .setScale(PEOPLE_SCALE * (down ? 1 : look.x), PEOPLE_SCALE * (down ? 1 : look.y))
      .setRotation(down ? lying : look.tilt)
      .setAlpha(down ? 0.85 : 1)
      .setDepth(down ? player.pos.y : depth);
    if (player.hurt > 0) rig.sprite.setTintFill(0xff8080);
    else if (down) rig.sprite.setTint(0x8c8ca0);
    else rig.sprite.clearTint();
    const headOver = !down && gunHidden(player.aim);
    rig.head.setVisible(headOver);
    if (headOver) {
      rig.head
        .setFrame(rig.sprite.frame.name)
        .setCrop(0, 0, FRAME, HEAD_ROWS)
        .setPosition(rig.sprite.x, rig.sprite.y)
        .setScale(rig.sprite.scaleX, rig.sprite.scaleY)
        .setRotation(rig.sprite.rotation)
        .setDepth(depth + 0.4);
      if (player.hurt > 0) rig.head.setTintFill(0xff8080);
      else rig.head.clearTint();
    }
    shadows.fillEllipse(player.pos.x, player.pos.y + FEET - 2, down ? 44 : 30, 11);

    const label = local && !down ? "" : `${this.scene.net?.names[player.id] ?? `Player ${player.id + 1}`}${down ? `\nDOWN ${Math.ceil(player.bleedLeft)}` : ""}`;
    rig.tag.setVisible(label !== "").setText(label).setPosition(player.pos.x, player.pos.y - (down ? 24 : 64));

    if (player.weaponIndex !== rig.lastWeapon) {
      rig.lastWeapon = player.weaponIndex;
      rig.swapAt = this.scene.time.now;
    }
    if (down) {
      rig.gun.setVisible(false);
      return;
    }
    const weapon = currentWeapon(player);
    const gunId = GUN_ART[weapon.id] ? weapon.id : "smg";
    const art = GUN_ART[gunId];
    const pose = holdPose({ weaponId: gunId, sinceShot: player.sinceShot, reloadLeft: player.reloadLeft, reloadDuration: weapon.reloadDuration, sinceSwap: (this.scene.time.now - rig.swapAt) / 1000 });
    const knifeOut = player.meleeSwing > 0;
    const { hand, rotation, arms } = holdAt(player.aim, gunId, pose, knifeOut);
    const shown = gunProjection(rotation);
    rig.gun
      .setTexture(`gun-${gunId}`)
      .setOrigin(art.grip.x / art.w, art.grip.y / art.h)
      .setPosition(player.pos.x + look.dx + hand.x, player.pos.y + look.dy + hand.y)
      .setRotation(shown.angle)
      .setScale(GUN_SCALE * shown.length, GUN_SCALE)
      .setFlipY(Math.cos(player.aim) < 0)
      .setDepth(gunHidden(player.aim) ? depth - 0.3 : depth + 0.5);
    const gunTint = weapon.look.tint;
    if (local) this.scene.gunFx.place({ x: player.pos.x + look.dx + hand.x, y: player.pos.y + look.dy + hand.y }, rotation, Math.cos(player.aim) < 0, gunId);
    if (player.hurt > 0) rig.gun.setTintFill(0xff8080);
    else if (gunTint !== null) rig.gun.setTint(gunTint);
    else rig.gun.clearTint();
    rig.arms.place(arms, { x: player.pos.x + look.dx, y: player.pos.y + look.dy }, depth, player.hurt > 0);
    rig.gun.setVisible(!knifeOut);
  }

  drawTeam(fx: Phaser.GameObjects.Graphics): void {
    const { players } = this.scene.sim;
    if (players.length < 2) return;
    for (const player of players) {
      if (player.out) continue;
      const color = Phaser.Display.Color.HexStringToColor(TEAM_COLORS[player.id % TEAM_COLORS.length]).color;
      const down = isDown(player);
      fx.lineStyle(2, color, down ? 0.9 : 0.55);
      fx.strokeEllipse(player.pos.x, player.pos.y + FEET - 2, down ? 52 : 36, down ? 20 : 14);
      if (down) {
        const w = 40;
        const x = player.pos.x - w / 2;
        const y = player.pos.y + FEET + 8;
        fx.fillStyle(0x000000, 0.7);
        fx.fillRect(x - 1, y - 1, w + 2, 12);
        fx.fillStyle(0xd33a3a, 1);
        fx.fillRect(x, y, w * Math.max(0, Math.min(1, player.bleedLeft / REVIVE.bleedSeconds)), 4);
        if (player.revive > 0) {
          fx.fillStyle(0x7dff3c, 1);
          fx.fillRect(x, y + 5, w * Math.max(0, Math.min(1, player.revive / REVIVE.seconds)), 4);
        }
      } else if (player.id !== this.scene.localPlayer) {
        const w = 30;
        fx.fillStyle(0x000000, 0.7);
        fx.fillRect(player.pos.x - w / 2 - 1, player.pos.y - 59, w + 2, 6);
        fx.fillStyle(0x7dff3c, 1);
        fx.fillRect(player.pos.x - w / 2, player.pos.y - 58, w * Math.max(0, Math.min(1, player.health / player.maxHealth)), 4);
      }
    }
  }

  dropCorpse(id: number, defId: string, pos: Point, angle: number | undefined): void {
    const sprite = this.enemySprites.get(id);
    if (!sprite) return;
    const body = sprite.body;
    const frameName = Number(body.frame.name);
    const scale = LOOKS[defId]?.scale ?? PEOPLE_SCALE;
    const feet = FEET * (scale / PEOPLE_SCALE);
    const image = this.scene.add
      .image(pos.x, pos.y + feet, body.texture.key, frameName)
      .setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y + FEET / PEOPLE_SCALE / FRAME)
      .setScale(scale)
      .setTint(0x8a8a8a)
      .setDepth(pos.y + feet - 30);
    this.scene.worldLayer.add(image);
    this.corpses.push({ image, age: 0, side: fallSide(angle, id) });
    const cap = this.scene.lowQuality ? CORPSE_CAP.low : CORPSE_CAP.normal;
    while (this.corpses.length > cap) this.corpses.shift()?.image.destroy();
  }

  updateCorpses(dt: number): void {
    for (const corpse of this.corpses) {
      corpse.age += dt;
      const pose = corpsePose(corpse.age, corpse.side);
      corpse.image.setRotation(pose.tilt).setAlpha(pose.alpha);
    }
    const gone = (corpse: Corpse): boolean => corpsePose(corpse.age, corpse.side).gone;
    for (const corpse of this.corpses.filter(gone)) corpse.image.destroy();
    this.corpses = this.corpses.filter((corpse) => !gone(corpse));
  }
}
