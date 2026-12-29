import * as Phaser from "phaser";
import { enemyDef, isDormant } from "@/lib/stackdead/sim";
import { HOT, INK, SLIME, drawBadge } from "../hud-style";
import type { Pad } from "./controls";
import { type Point, type ButtonName, BUTTON_NAMES, type SceneShared, COLORS, STICK_RADIUS } from "./shared";

/** CSS pixels. */
const KNOB_RADIUS = 15;
const BUTTON_DRAW_RADIUS = 18;

/** The thumb stick and buttons drawn on a touch screen. Reading them is controls.ts. */
export class TouchControls {
  constructor(
    private readonly scene: SceneShared,
    private readonly swapIcon: Phaser.GameObjects.Image,
    private readonly buttonLabels: Record<ButtonName, Phaser.GameObjects.Text>,
  ) {}

  get objects(): Phaser.GameObjects.Text[] {
    return Object.values(this.buttonLabels);
  }

  place(): void {
    const { u, buttons } = this.scene.layoutNow;
    for (const name of BUTTON_NAMES) this.buttonLabels[name].setFontSize(Math.round(9 * u)).setAlpha(0.9).setPosition(buttons[name].x, buttons[name].y);
  }

  /** `gunId` and `art` are the held gun, shown on the swap button. */
  draw(g: Phaser.GameObjects.Graphics, gunId: string, art: { w: number; h: number } | undefined, playing: boolean): void {
    const { u, buttons } = this.scene.layoutNow;
    const showControls = this.scene.touch && playing;
    for (const label of Object.values(this.buttonLabels)) label.setVisible(false);
    this.swapIcon.setVisible(false);
    if (!showControls) return;

    this.drawPad(g, this.scene.layoutNow.moveHome, this.scene.controls.moveStick);
    this.drawTouch(g);

    const disc = (at: Point, radius: number, lit: boolean): void => {
      g.fillStyle(0xffffff, lit ? 0.3 : 0.13);
      g.fillCircle(at.x, at.y, radius);
    };
    const canSwap = this.scene.me.weaponIds.length > 1;
    if (canSwap) {
      const at = buttons.swap;
      disc(at, BUTTON_DRAW_RADIUS * u, false);
      this.swapIcon
        .setTexture(`gun-${gunId}`)
        .setScale(Math.min((22 * u) / (art?.w ?? 30), (12 * u) / (art?.h ?? 12)))
        .setPosition(at.x, at.y)
        .setAlpha(0.95)
        .setVisible(true);
    }
    const k = buttons.melee;
    disc(k, BUTTON_DRAW_RADIUS * u, false);
    g.fillStyle(0xe9f3d8, 0.95);
    g.fillTriangle(k.x - 7 * u, k.y + 3 * u, k.x + 8 * u, k.y - 8 * u, k.x + 3 * u, k.y + 4 * u);
    g.fillStyle(SLIME.mid, 0.95);
    g.fillRoundedRect(k.x - 9 * u, k.y + 2 * u, 7 * u, 4 * u, 1.5 * u);
    const gr = buttons.grenade;
    const haveGrenade = this.scene.me.grenades > 0;
    disc(gr, BUTTON_DRAW_RADIUS * u, false);
    g.fillStyle(0xcfe3a8, haveGrenade ? 0.95 : 0.35);
    g.fillCircle(gr.x, gr.y + 2 * u, 7 * u);
    g.fillRect(gr.x - 2.5 * u, gr.y - 8 * u, 5 * u, 4 * u);
    g.lineStyle(1.5 * u, 0xcfe3a8, haveGrenade ? 0.95 : 0.35);
    g.lineBetween(gr.x + 2 * u, gr.y - 7 * u, gr.x + 8 * u, gr.y - 4 * u);
    this.buttonLabels.grenade.setVisible(true).setText(String(this.scene.me.grenades)).setFontSize(Math.round(10 * u)).setAlpha(0.95).setPosition(gr.x + 12 * u, gr.y + 11 * u);
    const r = buttons.reload;
    disc(r, BUTTON_DRAW_RADIUS * u, this.scene.me.reloadLeft > 0);
    const arrow = 7 * u;
    g.lineStyle(2 * u, 0xe9f3d8, 0.95);
    g.beginPath();
    g.arc(r.x, r.y, arrow, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(220), false);
    g.strokePath();
    const tip = Phaser.Math.DegToRad(220);
    const tx = r.x + Math.cos(tip) * arrow;
    const ty = r.y + Math.sin(tip) * arrow;
    g.fillStyle(0xe9f3d8, 0.95);
    g.fillTriangle(tx - 4 * u, ty - 3 * u, tx + 3 * u, ty - 4 * u, tx + 1 * u, ty + 4 * u);

    if (this.scene.nearby) {
      const use = buttons.use;
      const held = this.scene.controls.usePointer !== null;
      const radius = (BUTTON_DRAW_RADIUS + 6) * u * (held ? 0.94 : 1);
      if (this.scene.nearby.affordable) drawBadge(g, use.x, use.y, radius, u, held ? 0.8 : 1);
      else {
        g.fillStyle(HOT.deep, 1);
        g.fillCircle(use.x, use.y, radius);
        g.fillStyle(HOT.mid, 1);
        g.fillCircle(use.x, use.y - radius * 0.1, radius * 0.88);
      }
      this.buttonLabels.use.setVisible(true).setFontSize(Math.round(11 * u)).setAlpha(1).setColor(this.scene.nearby.affordable ? INK.slimeDark : "#ffffff").setStroke(INK.slimeDark, 0);
    }
  }

  private drawPad(g: Phaser.GameObjects.Graphics, home: Point, pad: Pad | null): void {
    const { u } = this.scene.layoutNow;
    const vector = this.scene.controls.padVector(pad);
    const kx = home.x + vector.x * STICK_RADIUS * u;
    const ky = home.y + vector.y * STICK_RADIUS * u;
    if (pad === null) {
      g.fillStyle(0xffffff, 0.16);
      g.fillCircle(kx, ky, KNOB_RADIUS * 1.2 * u);
      return;
    }
    g.fillStyle(0xffffff, 0.08);
    g.fillCircle(home.x, home.y, KNOB_RADIUS * 1.6 * u);
    g.fillStyle(0xffffff, 0.34);
    g.fillCircle(kx, ky, KNOB_RADIUS * 1.5 * u);
  }

  private drawTouch(g: Phaser.GameObjects.Graphics): void {
    const touch = this.scene.controls.fireTouch;
    if (!touch) return;
    const { u } = this.scene.layoutNow;
    g.lineStyle(2 * u, SLIME.glow, 0.4);
    g.strokeCircle(touch.x, touch.y, KNOB_RADIUS * u);
    const locked = touch.lock ? this.scene.sim.enemies.find((enemy) => enemy.id === touch.lock?.id) : undefined;
    if (!locked || isDormant(locked)) return;
    const at = this.scene.worldToScreen(locked.pos.x, locked.pos.y);
    g.lineStyle(2 * u, COLORS.lock, 0.85);
    g.strokeCircle(at.x, at.y, enemyDef(locked.defId).radius * this.scene.zoom + 5 * u);
  }
}
