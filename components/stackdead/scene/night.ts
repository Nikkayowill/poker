import * as Phaser from "phaser";
import { PICKUPS } from "@/lib/stackdead/content";
import { fuseGuarded, isSleepingGuardian, rectCentre, roomOpen } from "@/lib/stackdead/sim";
import type { Vec } from "@/lib/stackdead/types";
import type { SceneShared } from "./shared";

const NIGHT = { color: "6, 9, 22", alpha: 0.78, scale: 0.4, playerLight: 380, zombieLight: 54, zombiePeak: 0.7, muzzleLight: 300, warm: "255, 176, 90" };
const GLOW = { machine: 120, note: 80, fuse: 100, window: 110, pickup: 70 };

/** The dark over the map, with holes cut for every light, and the screen's vignette. */
export class Night {
  private readonly night: Phaser.Textures.CanvasTexture;
  private readonly dark: Phaser.GameObjects.Image;
  private readonly vignette: Phaser.GameObjects.Image;
  private frame = 0;
  private stale = true;

  constructor(private readonly scene: SceneShared, layer: Phaser.GameObjects.Layer) {
    this.night = scene.textures.createCanvas("night", 64, 64) as Phaser.Textures.CanvasTexture;
    this.dark = scene.add.image(0, 0, "night").setOrigin(0, 0);
    const vignette = scene.textures.createCanvas("vignette", 256, 256) as Phaser.Textures.CanvasTexture;
    const context = vignette.getContext();
    const gradient = context.createRadialGradient(128, 128, 84, 128, 128, 182);
    gradient.addColorStop(0, "rgba(8, 4, 16, 0)");
    gradient.addColorStop(1, "rgba(8, 4, 16, 0.5)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    vignette.refresh();
    this.vignette = scene.add.image(0, 0, "vignette").setOrigin(0, 0);
    layer.add([this.dark, this.vignette]);
  }

  resize(width: number, height: number): void {
    this.vignette.setDisplaySize(width, height);
    this.night.setSize(Math.ceil(width * NIGHT.scale), Math.ceil(height * NIGHT.scale));
    this.dark.setDisplaySize(width, height);
    this.stale = true;
  }

  /** Redrawn every other frame; a resize clears it, so that redraws at once. */
  update(): void {
    this.frame += 1;
    if (this.frame % 2 !== 0 && !this.stale) return;
    this.draw();
    this.stale = false;
  }

  private draw(): void {
    const { arena } = this.scene.sim;
    const player = this.scene.me;
    const { width, height } = this.scene.layoutNow;
    const now = this.scene.time.now;
    const ctx = this.night.getContext();
    const w = this.night.width;
    const h = this.night.height;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgba(${NIGHT.color}, ${NIGHT.alpha})`;
    ctx.fillRect(0, 0, w, h);
    const pool = (x: number, y: number, radius: number, color: string, peak: number): void => {
      const at = this.scene.worldToScreen(x, y);
      const reach = radius * this.scene.zoom;
      if (at.x + reach < 0 || at.y + reach < 0 || at.x - reach > width || at.y - reach > height) return;
      const cx = at.x * NIGHT.scale;
      const cy = at.y * NIGHT.scale;
      const r = reach * NIGHT.scale;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      gradient.addColorStop(0, `rgba(${color}, ${peak})`);
      gradient.addColorStop(0.3, `rgba(${color}, ${peak * 0.8})`);
      gradient.addColorStop(0.65, `rgba(${color}, ${peak * 0.32})`);
      gradient.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    const open = (room: string): boolean => roomOpen(this.scene.sim, room);
    const lamps = (arena.lamps ?? []).map((lamp) => ({
      ...lamp,
      r: lamp.r * (lamp.flicker && Math.sin(now / 37 + lamp.x) + Math.sin(now / 91 + lamp.y) > 1.7 ? 0.55 : 1),
    }));
    const glows: { x: number; y: number; r: number }[] = [];
    const glow = (at: Vec, r: number, dy = 0) => glows.push({ x: at.x, y: at.y + dy, r });
    const { egg } = arena;
    const { stage } = this.scene.sim.egg;
    for (const barricade of arena.barricades ?? []) if (open(barricade.room)) glow(rectCentre(barricade.rect), GLOW.window);
    for (const stand of [...(arena.buys ?? []), ...(arena.perks ?? []), ...(arena.packs ?? [])]) if (open(stand.room)) glow(stand.face, GLOW.machine, 20);
    if (egg && open(egg.generator.room)) glow(egg.generator.face, stage === "lockdown" ? GLOW.machine * 2 : GLOW.machine, 20);
    if (egg?.exit && stage === "done" && open(egg.exit.room)) glow(egg.exit.pos, GLOW.machine * 1.8, -30);
    for (const log of arena.logs ?? []) if (open(log.room) && !this.scene.sim.logs.includes(log.id)) glow(log.pos, GLOW.note);
    for (const fuse of egg?.fuses ?? []) if (open(fuse.room) && !this.scene.sim.egg.fuses.includes(fuse.id) && !fuseGuarded(this.scene.sim, fuse.id)) glow(fuse.pos, GLOW.fuse);
    for (const pickup of this.scene.sim.pickups) glow(pickup.pos, GLOW.pickup + PICKUPS.radius);
    for (const enemy of this.scene.sim.enemies) if (enemy.spitWind) glow(enemy.pos, 90);
    for (const glob of this.scene.sim.spits) glow(glob.pos, 46);
    for (const grenade of this.scene.sim.grenades) glow(grenade.pos, 60);

    ctx.globalCompositeOperation = "destination-out";
    pool(player.pos.x, player.pos.y, NIGHT.playerLight * (1 + 0.015 * Math.sin(now / 410)), "0, 0, 0", 1);
    const flash = this.scene.gunFx.flashAt();
    if (flash && this.scene.sim.status === "playing") pool(flash.x, flash.y, NIGHT.muzzleLight, "0, 0, 0", 1);
    for (const lamp of lamps) pool(lamp.x, lamp.y, lamp.r, "0, 0, 0", 1);
    for (const { x, y, r } of glows) pool(x, y, r, "0, 0, 0", 1);
    for (const enemy of this.scene.sim.enemies) {
      if (enemy.health > 0 && !isSleepingGuardian(enemy)) pool(enemy.pos.x, enemy.pos.y, NIGHT.zombieLight, "0, 0, 0", NIGHT.zombiePeak);
    }
    ctx.globalCompositeOperation = "source-over";
    for (const lamp of lamps) pool(lamp.x, lamp.y, lamp.r * 0.8, NIGHT.warm, 0.16);
    this.night.refresh();
  }
}
