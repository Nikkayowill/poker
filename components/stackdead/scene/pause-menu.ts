import * as Phaser from "phaser";
import type { LoreLog } from "@/lib/stackdead/types";
import { INK, SLIME, drawPanel } from "../hud-style";
import { type SceneShared, PAUSE_ROW } from "./shared";

/** The pause card's notes screens and buttons. The "PAUSED" card itself is drawn by the HUD. */
export class PauseMenu {
  view: "menu" | "list" | "note" = "menu";
  noteId = "";
  buttons: { id: string; rect: Phaser.Geom.Rectangle }[] = [];
  private readonly labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: SceneShared,
    private readonly title: Phaser.GameObjects.Text,
    private readonly body: Phaser.GameObjects.Text,
    private readonly note: Phaser.GameObjects.Text,
    text: () => Phaser.GameObjects.Text,
  ) {
    for (let n = 0; n < 8; n += 1) this.labels.push(text().setOrigin(0.5).setVisible(false));
  }

  get objects(): Phaser.GameObjects.Text[] {
    return this.labels;
  }

  hide(): void {
    this.buttons = [];
    for (const label of this.labels) label.setVisible(false);
  }

  button(g: Phaser.GameObjects.Graphics, slot: number, id: string, label: string, x: number, y: number, w: number, h: number): void {
    const { u } = this.scene.layoutNow;
    g.fillStyle(SLIME.deep, 0.95);
    g.fillRoundedRect(x, y, w, h, h / 2);
    g.lineStyle(1.5 * u, SLIME.glow, 0.8);
    g.strokeRoundedRect(x, y, w, h, h / 2);
    this.labels[slot]
      .setText(label)
      .setFontSize(Math.round(14 * u))
      .setColor(INK.pale)
      .setStroke(INK.stroke, Math.round(3 * u))
      .setPosition(x + w / 2, y + h / 2)
      .setVisible(true);
    this.buttons.push({ id, rect: new Phaser.Geom.Rectangle(x, y, w, h) });
  }

  drawNotes(g: Phaser.GameObjects.Graphics, found: LoreLog[], open: LoreLog | undefined): void {
    const { u, width, height } = this.scene.layoutNow;
    const tb = this.title.getBounds();
    const row = PAUSE_ROW * u;
    const gap = 6 * u;
    this.body.setVisible(false);
    if (open) {
      this.note.setText(open.text).setVisible(true).setAlpha(1);
      const lb = this.note.getBounds();
      const total = tb.height + 12 * u + lb.height + 16 * u + row;
      const top = height / 2 - total / 2;
      this.title.setOrigin(0.5, 0).setPosition(width / 2, top);
      this.note.setPosition(width / 2, top + tb.height + 12 * u);
      const w = Math.max(lb.width, tb.width) + 56 * u;
      drawPanel(g, width / 2 - w / 2, top - 20 * u, w, total + 40 * u, 18 * u, u, SLIME.glow, 0.94);
      this.button(g, 0, "back", "BACK", width / 2 - 70 * u, top + total - row, 140 * u, row);
      return;
    }
    const shown = found.slice(0, this.labels.length - 1);
    const w = Math.min(width * 0.8, 380 * u);
    const total = tb.height + 12 * u + shown.length * (row + gap) + row;
    const top = height / 2 - total / 2;
    this.title.setOrigin(0.5, 0).setPosition(width / 2, top);
    drawPanel(g, width / 2 - w / 2, top - 20 * u, w, total + 40 * u, 18 * u, u, SLIME.glow, 0.94);
    shown.forEach((entry, index) => {
      this.button(g, index, `note:${entry.id}`, `${index + 1}. ${entry.title}`, width / 2 - w / 2 + 24 * u, top + tb.height + 12 * u + index * (row + gap), w - 48 * u, row);
    });
    this.button(g, shown.length, "back", "BACK", width / 2 - 70 * u, top + total - row, 140 * u, row);
  }

  /** Frames are stopped while the card is up, so it is drawn again by hand. */
  press(id: string): void {
    if (id === "notes") this.view = "list";
    else if (id === "back") this.view = this.view === "note" ? "list" : "menu";
    else if (id.startsWith("note:")) {
      this.view = "note";
      this.noteId = id.slice(5);
    }
    this.scene.hud.draw();
  }
}
