import * as Phaser from "phaser";
import { BARRELS, BARRICADE, GRENADES, PACK, PERKS } from "@/lib/stackdead/content";
import { FEET, GUN_ART } from "@/lib/stackdead/people";
import { boardsAt, rectCentre, roomOpen } from "@/lib/stackdead/sim";
import { TOWN_ARENA } from "@/lib/stackdead/town";
import { TOWN_PROPS } from "@/lib/stackdead/town-map";
import type { Arena, PropArt, Rect, SecretRoom, Vec } from "@/lib/stackdead/types";
import { HUD_FONT, HUD_WEIGHT, INK } from "../hud-style";
import { type Point, type SceneShared, COLORS, DEPTH } from "./shared";

const WATER_SCALE = 2;
const SECRET_VOID = 924;
const FENCE_SCALE = 2;
const PLANK_THICKNESS = 32;
/** Pictures taller than this go see-through while someone stands behind them. */
const TALL_PROP = 110;
const ROOF_FADE = 0.4;
const SHADOW_SPREAD: Partial<Record<PropArt, number>> = { barn: 0.95, farmhouse: 0.95, workshop: 0.95, pine: 0.5, tree: 0.6, well: 0.8, bus: 0.95, "tractor-left": 0.95, "tractor-right": 0.95 };

interface Roof {
  sprite: Phaser.GameObjects.Image;
  box: Rect;
  base: number;
}

type Place = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

/** The map as Phaser objects: ground, water, props, shop boards, barricades, the secret room and barrels. */
export class WorldView {
  /** The map the objects below were built from. */
  builtArena: Arena | null = null;
  private worldObjects: Phaser.GameObjects.GameObject[] = [];
  private roofs: Roof[] = [];
  private boardGfx = new Map<string, Phaser.GameObjects.Graphics>();
  private doorProps = new Map<string, Phaser.GameObjects.Image[]>();
  private openedProps = new Map<string, Phaser.GameObjects.Image[]>();
  private waters: { base: Phaser.GameObjects.TileSprite; ripples: Phaser.GameObjects.TileSprite; flow: Vec }[] = [];
  private barrelGfx = new Map<number, Phaser.GameObjects.Graphics>();
  private buyBoards = new Map<string, Phaser.GameObjects.Graphics>();
  private buyGuns = new Map<string, Phaser.GameObjects.Image>();
  private priceTags = new Map<string, Phaser.GameObjects.Text>();
  private generatorBoard: Phaser.GameObjects.Graphics | null = null;
  private portalIn?: Phaser.GameObjects.Image;
  private portalBack?: Phaser.GameObjects.Image;
  private portalGlow: Phaser.GameObjects.Image[] = [];
  private boxGun?: Phaser.GameObjects.Image;

  constructor(private readonly scene: SceneShared) {}

  /** Destroys everything `build` made, ready to build another map. */
  destroy(): void {
    for (const object of this.worldObjects) object.destroy();
    this.worldObjects = [];
    for (const tag of this.priceTags.values()) tag.destroy();
    this.roofs = [];
    this.waters = [];
    for (const map of [this.boardGfx, this.doorProps, this.openedProps, this.buyBoards, this.buyGuns, this.priceTags] as Map<string, unknown>[]) map.clear();
    this.generatorBoard = null;
    this.portalIn = undefined;
    this.portalBack = undefined;
    this.portalGlow = [];
    this.boxGun = undefined;
  }

  clearBarrels(): void {
    for (const g of this.barrelGfx.values()) g.destroy();
    this.barrelGfx.clear();
  }

  scrollWater(frame: number): void {
    for (const { base, ripples, flow } of this.waters) {
      base.tilePositionX += (flow.x * frame) / WATER_SCALE;
      base.tilePositionY += (flow.y * frame) / WATER_SCALE;
      ripples.tilePositionX += (flow.x * 1.7 * frame + 5 * frame) / WATER_SCALE;
      ripples.tilePositionY += (flow.y * 1.7 * frame) / WATER_SCALE;
    }
  }

  build(): void {
    const arena = this.scene.sim.arena;
    this.builtArena = arena;
    const place: Place = (object) => {
      this.scene.worldLayer.add(object);
      this.worldObjects.push(object);
      return object;
    };

    // The water lies under the ground, which has the water cut out of it, so it shows through and keeps moving.
    for (const area of arena.water ?? []) {
      const make = (key: string, alpha: number) =>
        place(this.scene.add.tileSprite(area.x, area.y, area.w, area.h, key).setOrigin(0, 0).setTileScale(WATER_SCALE).setAlpha(alpha).setDepth(DEPTH.ground - 10));
      const base = make("world-water", 1);
      const ripples = make("world-water-glint", 0.9).setDepth(DEPTH.ground - 9);
      this.waters.push({ base, ripples, flow: area.flow });
    }
    place(this.scene.add.image(0, 0, arena.ground.key).setOrigin(0, 0).setScale(arena.ground.scale).setDepth(DEPTH.ground));

    const shadows = place(this.scene.add.graphics().setDepth(DEPTH.decals + 1));
    shadows.fillStyle(0x000000, 0.24);
    for (const prop of arena.props) {
      if (prop.flat) {
        const flat = place(this.scene.add.image(prop.x, prop.y, `world-${prop.art}`).setOrigin(0.5, 1).setScale(prop.scale).setDepth(DEPTH.decals + 2));
        if (prop.door) this.doorProps.set(prop.door, [...(this.doorProps.get(prop.door) ?? []), flat]);
        if (prop.opens) {
          flat.setVisible(false);
          this.openedProps.set(prop.opens, [...(this.openedProps.get(prop.opens) ?? []), flat]);
        }
        continue;
      }
      const source = this.scene.textures.get(`world-${prop.art}`).getSourceImage();
      const width = source.width * prop.scale;
      const height = source.height * prop.scale;
      const spread = SHADOW_SPREAD[prop.art] ?? 0.8;
      shadows.fillEllipse(prop.x + width * 0.08, prop.y - 3, width * spread, Math.max(10, width * 0.17));
      const sprite = place(this.scene.add.image(prop.x, prop.y, `world-${prop.art}`).setOrigin(0.5, 1).setScale(prop.scale).setDepth(prop.y));
      if (prop.door) this.doorProps.set(prop.door, [...(this.doorProps.get(prop.door) ?? []), sprite]);
      if (height > TALL_PROP) this.roofs.push({ sprite, box: { x: prop.x - width / 2, y: prop.y - height, w: width, h: height }, base: prop.y });
    }

    if (arena === TOWN_ARENA) this.buildTownProps(place, shadows);
    if (arena.secret) this.buildSecret(arena.secret, place);
    for (const piece of arena.fencePieces ?? []) {
      const rail = this.scene.add.image(piece.x, piece.y, "world-fence-rail").setScale(FENCE_SCALE).setOrigin(0.5, 0.5).setAngle(piece.angle).setDepth(piece.y);
      rail.setY(piece.y + 12 - (rail.height * FENCE_SCALE * Math.cos((piece.angle * Math.PI) / 180)) / 2);
      place(rail);
    }

    for (const barricade of arena.barricades ?? []) {
      const horizontal = barricade.rect.w >= barricade.rect.h;
      const depth = horizontal ? barricade.rect.y + barricade.rect.h + 3 : barricade.rect.y + barricade.rect.h / 2;
      this.boardGfx.set(barricade.id, place(this.scene.add.graphics().setDepth(depth)));
    }
    for (const door of arena.doors ?? []) {
      const centre = rectCentre(door.rect);
      this.addPriceTag(door.id, centre.x, centre.y - 52, door.cost > 0 ? String(door.cost) : door.needsPower ? "NEEDS POWER" : "FREE");
    }
    const board = (id: string, face: Vec, half: Point, fill: number, alpha: number, edge: number): Phaser.GameObjects.Graphics => {
      const g = place(this.scene.add.graphics().setDepth(face.y + 40));
      g.fillStyle(fill, alpha).fillRoundedRect(face.x - half.x, face.y - half.y, half.x * 2, half.y * 2, 5);
      g.lineStyle(2, edge, 1).strokeRoundedRect(face.x - half.x, face.y - half.y, half.x * 2, half.y * 2, 5);
      this.buyBoards.set(id, g);
      return g;
    };
    const shopBoard = (id: string, face: Vec, price: number) => {
      this.addPriceTag(id, face.x, face.y + 12, String(price));
      return board(id, face, { x: 40, y: 20 }, 0x1b2820, 0.94, 0xd9a441);
    };
    const machineBoard = (id: string, face: Vec, fill: number, edge: number, name: string, price: number) => {
      board(id, face, { x: 44, y: 24 }, fill, 0.96, edge);
      this.addPriceTag(id, face.x, face.y - 7, name.toUpperCase());
      this.addPriceTag(`${id}-price`, face.x, face.y + 10, String(price));
    };
    for (const { id, face, weaponId, cost } of arena.buys ?? []) {
      shopBoard(id, face, cost);
      const gun = place(this.scene.add.image(face.x, face.y - 5, `gun-${weaponId}`).setScale(Math.min(2, 60 / (GUN_ART[weaponId]?.w ?? 30))).setDepth(face.y + 40.1));
      this.buyGuns.set(id, gun);
    }
    for (const { id, face } of arena.grenadeBuys ?? []) {
      const g = shopBoard(id, face, GRENADES.cost);
      g.fillStyle(0xcfe3a8, 1).fillCircle(face.x, face.y - 4, 8);
      g.fillStyle(0x6f8a4a, 1).fillRect(face.x - 3, face.y - 15, 6, 4);
    }
    for (const machine of arena.perks ?? []) {
      const perk = PERKS[machine.perk];
      machineBoard(machine.id, machine.face, 0x151a22, perk.color, perk.name, perk.cost);
    }
    if (arena.egg?.exit) this.addPriceTag("exit", arena.egg.exit.face.x, arena.egg.exit.face.y, "THE BUS");
    if (arena.egg) {
      const { face } = arena.egg.generator;
      this.generatorBoard = place(this.scene.add.graphics().setDepth(face.y + 40));
      this.addPriceTag("generator", face.x, face.y - 2, "GENERATOR");
    }
    for (const machine of arena.packs ?? []) machineBoard(machine.id, machine.face, 0x24153a, 0xb583ff, PACK.label, machine.cost);
  }

  private buildTownProps(place: Place, shadows: Phaser.GameObjects.Graphics): void {
    // These came in after the first load, so they are not covered by the pixel filter set in create.
    for (const key of ["town-ground", "town-props"]) this.scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    for (const [frame, x, y, scale, originX, originY] of TOWN_PROPS) {
      const sprite = place(this.scene.add.image(x, y, "town-props", frame).setOrigin(originX, originY).setScale(scale).setDepth(y));
      const width = sprite.displayWidth;
      const height = sprite.displayHeight;
      if (height > TALL_PROP) {
        shadows.fillEllipse(x + width * 0.08, y - 3, width * 0.8, Math.max(10, width * 0.17));
        this.roofs.push({ sprite, box: { x: x - width * originX, y: y - height * originY, w: width, h: height }, base: y });
      }
    }
  }

  private buildSecret(secret: SecretRoom, place: Place): void {
    place(this.scene.add.rectangle(0, this.scene.sim.arena.height - SECRET_VOID, this.scene.sim.arena.width, SECRET_VOID, 0x07060c).setOrigin(0, 0).setDepth(DEPTH.ground + 1));
    place(this.scene.add.image(secret.rect.x, secret.rect.y, "world-secret-room").setOrigin(0, 0).setScale(2).setDepth(DEPTH.ground + 2));
    place(this.scene.add.image(secret.box.pos.x, secret.box.pos.y, "world-mystery-box").setOrigin(0.5, 1).setScale(1.9).setDepth(secret.box.pos.y));
    const swirl = (at: Vec, depth: number): Phaser.GameObjects.Image =>
      place(this.scene.add.image(at.x, at.y, "world-portal").setScale(2.1).setDepth(depth).setVisible(false));
    this.portalIn = swirl(secret.portal, secret.portal.y + 8);
    this.portalBack = swirl(secret.back, secret.back.y - 4);
    this.portalGlow = [secret.portal, secret.back].map((at) => place(this.scene.add.image(at.x, at.y, "world-portal").setScale(3.1).setAlpha(0.25).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.flat).setVisible(false)));
    this.boxGun = place(this.scene.add.image(secret.box.pos.x, secret.box.pos.y - 70, "gun-pistol").setDepth(DEPTH.effects - 2).setVisible(false));
    this.addPriceTag("box", secret.box.face.x, secret.box.face.y - 22, "MYSTERY BOX");
    this.addPriceTag("box-price", secret.box.face.x, secret.box.face.y - 6, String(secret.boxCost));
    this.addPriceTag("back", secret.back.x, secret.back.y - 52, "BACK");
  }

  private addPriceTag(id: string, x: number, y: number, label: string): void {
    const text = this.scene.add
      .text(x, y, label, { fontFamily: HUD_FONT, fontStyle: HUD_WEIGHT, fontSize: "12px", color: INK.gold, stroke: INK.stroke, strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects - 1);
    this.priceTags.set(id, text);
    this.scene.worldLayer.add(text);
  }

  updateSecret(): void {
    const secret = this.scene.sim.arena.secret;
    if (!secret) return;
    const now = this.scene.time.now;
    const inside = this.scene.sim.secret;
    const open = this.scene.sim.egg.stage === "done" && !inside;
    this.portalIn?.setVisible(open).setAngle(now / 12);
    this.portalBack?.setVisible(inside).setAngle(now / 12);
    this.portalGlow[0]?.setVisible(open).setAngle(-now / 20).setAlpha(0.2 + 0.1 * Math.sin(now / 240));
    this.portalGlow[1]?.setVisible(inside).setAngle(-now / 20).setAlpha(0.2 + 0.1 * Math.sin(now / 240));
    const box = this.scene.sim.box;
    this.priceTags.get("box")?.setVisible(inside && !box);
    this.priceTags.get("box-price")?.setVisible(inside && !box);
    this.priceTags.get("back")?.setVisible(inside);
    if (!this.boxGun) return;
    if (!inside || !box) {
      this.boxGun.setVisible(false);
      return;
    }
    const spinning = box.rolling > 0;
    const id = spinning ? secret.guns[Math.floor(now / 110) % secret.guns.length] : box.gun;
    const art = GUN_ART[id];
    this.boxGun
      .setTexture(`gun-${id}`)
      .setScale(Math.min(3.2, 90 / (art?.w ?? 30)))
      .setPosition(secret.box.pos.x, secret.box.pos.y - 74 + (spinning ? 0 : Math.sin(now / 260) * 5))
      .setAlpha(!spinning && box.offer < 2.5 ? 0.5 + 0.5 * Math.sin(now / 70) ** 2 : 1)
      .setVisible(true);
  }

  drawBarricades(): void {
    const { arena, barricades } = this.scene.sim;
    for (const barricade of arena.barricades ?? []) {
      const g = this.boardGfx.get(barricade.id);
      if (!g) continue;
      g.clear();
      const { rect } = barricade;
      const boards = boardsAt(this.scene.sim, barricade.id);
      const horizontal = rect.w >= rect.h;
      const slot = PLANK_THICKNESS / BARRICADE.boards;
      const centre = rectCentre(rect);
      for (let n = 0; n < boards; n += 1) {
        const skew = (((n * 7 + rect.x + rect.y) % 5) - 2) * 0.8;
        g.fillStyle(COLORS.wood, 1);
        g.lineStyle(1, COLORS.woodEdge, 1);
        if (horizontal) {
          const y = rect.y + rect.h - PLANK_THICKNESS + 3 + n * slot;
          g.fillRect(rect.x + 1, y + skew * 0.3, rect.w - 2, slot - 0.8);
          g.strokeRect(rect.x + 1, y + skew * 0.3, rect.w - 2, slot - 0.8);
        } else {
          const x = centre.x - PLANK_THICKNESS / 2 + n * slot;
          g.fillRect(x + skew * 0.3, rect.y - 8, slot - 0.8, rect.h);
          g.strokeRect(x + skew * 0.3, rect.y - 8, slot - 0.8, rect.h);
        }
      }
      const entry = barricades.find((candidate) => candidate.id === barricade.id);
      if (entry && entry.fix > 0) {
        const w = 56;
        const y = centre.y + (horizontal ? (barricade.normal.y < 0 ? 30 : -30) : 0);
        const x = centre.x + (horizontal ? 0 : barricade.normal.x < 0 ? 30 : -30);
        g.fillStyle(0x000000, 0.65);
        g.fillRect(x - w / 2, y - 4, w, 8);
        g.fillStyle(0xffd98a, 1);
        g.fillRect(x - w / 2, y - 4, w * (entry.fix / BARRICADE.fixSeconds), 8);
      }
    }
    for (const door of arena.doors ?? []) {
      const open = this.scene.sim.doorsOpen.includes(door.id);
      this.priceTags.get(door.id)?.setVisible(!open);
      for (const sprite of this.doorProps.get(door.id) ?? []) sprite.setVisible(!open);
      for (const sprite of this.openedProps.get(door.id) ?? []) sprite.setVisible(open);
    }
    const live = this.scene.sim.power;
    for (const machine of arena.perks ?? []) {
      const here = roomOpen(this.scene.sim, machine.room);
      const owned = this.scene.me.perks.includes(machine.perk);
      const perk = PERKS[machine.perk];
      this.priceTags.get(machine.id)?.setVisible(here);
      const tag = this.priceTags.get(`${machine.id}-price`);
      tag?.setVisible(here && !owned);
      tag?.setText(String(live ? perk.cost : perk.earlyCost ?? perk.cost));
      this.buyBoards.get(machine.id)?.setAlpha(here ? (live || perk.earlyCost !== undefined ? 1 : 0.5) : 0.4);
    }
    if (arena.egg?.exit) this.priceTags.get("exit")?.setVisible(this.scene.sim.egg.stage === "done" && roomOpen(this.scene.sim, arena.egg.exit.room)).setColor("#9fe870");
    if (arena.egg && this.generatorBoard) {
      const { face, room } = arena.egg.generator;
      const here = roomOpen(this.scene.sim, room);
      const stage = this.scene.sim.egg.stage;
      const pulse = 0.5 + 0.5 * Math.sin(this.scene.time.now / 160);
      const g = this.generatorBoard;
      g.clear();
      g.fillStyle(stage === "lockdown" ? 0x3a1010 : 0x1a1a1a, 0.96);
      g.fillRoundedRect(face.x - 40, face.y - 18, 80, 36, 5);
      g.lineStyle(2, stage === "lockdown" ? 0xff4d4d : stage === "done" ? 0xffe066 : 0x777777, stage === "lockdown" ? 0.5 + 0.5 * pulse : 1);
      g.strokeRoundedRect(face.x - 40, face.y - 18, 80, 36, 5);
      g.setAlpha(here ? 1 : 0.4);
      this.priceTags.get("generator")?.setVisible(here).setColor(stage === "lockdown" ? "#ff7d7d" : stage === "done" ? "#ffe066" : "#9aa3af");
    }
    for (const machine of arena.packs ?? []) {
      const here = roomOpen(this.scene.sim, machine.room);
      this.priceTags.get(machine.id)?.setVisible(here);
      this.priceTags.get(`${machine.id}-price`)?.setVisible(here);
      this.buyBoards.get(machine.id)?.setAlpha(here ? (live ? 1 : 0.5) : 0.45);
    }
    for (const buy of arena.buys ?? []) {
      const here = roomOpen(this.scene.sim, buy.room);
      this.priceTags.get(buy.id)?.setVisible(here);
      this.buyBoards.get(buy.id)?.setAlpha(here ? 1 : 0.45);
      this.buyGuns.get(buy.id)?.setAlpha(here ? 1 : 0.4);
    }
    for (const crate of arena.grenadeBuys ?? []) {
      const here = roomOpen(this.scene.sim, crate.room);
      this.priceTags.get(crate.id)?.setVisible(here);
      this.buyBoards.get(crate.id)?.setAlpha(here ? 1 : 0.45);
    }
  }

  updateRoofs(frame: number): void {
    const behind = [this.scene.me.pos, ...this.scene.sim.enemies.map((enemy) => enemy.pos)];
    for (const roof of this.roofs) {
      const { x, y, w } = roof.box;
      const hiding = behind.some((at) => at.x > x - 12 && at.x < x + w + 12 && at.y - 34 > y && at.y + FEET < roof.base + 2);
      const target = hiding ? ROOF_FADE : 1;
      roof.sprite.setAlpha(roof.sprite.alpha + (target - roof.sprite.alpha) * Math.min(1, 10 * frame));
    }
  }

  syncBarrels(): void {
    const live = new Set<number>();
    for (const barrel of this.scene.sim.barrels) {
      live.add(barrel.id);
      let g = this.barrelGfx.get(barrel.id);
      if (!g) {
        g = this.scene.add.graphics();
        this.scene.worldLayer.add(g);
        this.barrelGfx.set(barrel.id, g);
        const { x, y } = barrel.pos;
        g.fillStyle(0x000000, 0.28);
        g.fillEllipse(x + 2, y + 12, BARRELS.radius * 2.2, BARRELS.radius * 0.8);
        g.fillStyle(0x8c3a1c, 1);
        g.fillRect(x - BARRELS.radius + 1, y - 12, BARRELS.radius * 2 - 2, 24);
        g.fillEllipse(x, y + 12, BARRELS.radius * 2 - 2, 10);
        g.fillStyle(0xc4532a, 1);
        g.fillRect(x - BARRELS.radius + 3, y - 12, BARRELS.radius * 2 - 6, 22);
        g.fillStyle(0xe8793a, 1);
        g.fillEllipse(x, y - 12, BARRELS.radius * 2 - 2, 11);
        g.lineStyle(2, 0x3a1608, 1);
        g.strokeEllipse(x, y - 12, BARRELS.radius * 2 - 2, 11);
        g.lineBetween(x - BARRELS.radius + 1, y - 12, x - BARRELS.radius + 1, y + 12);
        g.lineBetween(x + BARRELS.radius - 1, y - 12, x + BARRELS.radius - 1, y + 12);
        g.fillStyle(0xffd23f, 1);
        g.fillRect(x - 2, y - 4, 4, 7);
        g.fillCircle(x, y + 7, 2);
        g.setDepth(y + 12);
      }
    }
    for (const [id, g] of this.barrelGfx) {
      if (live.has(id)) continue;
      g.destroy();
      this.barrelGfx.delete(id);
    }
  }
}
