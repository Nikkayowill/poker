import * as Phaser from "phaser";
import { GRENADES, PERKS } from "@/lib/stackdead/content";
import { GUN_ART } from "@/lib/stackdead/people";
import { accuracy, collectedLogs, currentWeapon, enemyDef } from "@/lib/stackdead/sim";
import type { Rect } from "@/lib/stackdead/types";
import { GOLD, HOT, HUD_FONT, HUD_WEIGHT, INK, PLUM, SLIME, drawBadge, drawGlossBar, drawPanel, healthTone } from "../hud-style";
import { PauseMenu } from "./pause-menu";
import { type Point, type SceneShared, COLORS, PICKUP_COLORS, PAUSE_ROW } from "./shared";
import { TouchControls } from "./touch-controls";

const POINTER = 0xff6b5a;
const COMPASS_LETTERS = [
  { letter: "N", dx: 0, dy: -1 },
  { letter: "E", dx: 1, dy: 0 },
  { letter: "S", dx: 0, dy: 1 },
  { letter: "W", dx: -1, dy: 0 },
];

/** Everything drawn in screen space: bars, counters, banners, the pause and end cards, the compass and pointers. */
export class Hud {
  readonly pause: PauseMenu;
  /** Where the open note sits, so a tap on it can close it. */
  noteBox: Phaser.Geom.Rectangle | null = null;
  private readonly controlsArt: TouchControls;
  private readonly hud: Phaser.GameObjects.Graphics;
  private readonly healthText: Phaser.GameObjects.Text;
  private readonly statusText: Phaser.GameObjects.Text;
  private readonly ammoText: Phaser.GameObjects.Text;
  private readonly reserveText: Phaser.GameObjects.Text;
  private readonly hudGun: Phaser.GameObjects.Image;
  private readonly roundText: Phaser.GameObjects.Text;
  private readonly pointsText: Phaser.GameObjects.Text;
  private readonly leftText: Phaser.GameObjects.Text;
  private readonly leftIcon: Phaser.GameObjects.Image;
  private readonly bossText: Phaser.GameObjects.Text;
  private readonly bannerText: Phaser.GameObjects.Text;
  private readonly bannerBody: Phaser.GameObjects.Text;
  private readonly promptText: Phaser.GameObjects.Text;
  private readonly logText: Phaser.GameObjects.Text;
  private readonly compassLabels: Phaser.GameObjects.Text[] = [];
  private popups: { text: Phaser.GameObjects.Text; x: number; y: number; life: number }[] = [];

  constructor(private readonly scene: SceneShared, layer: Phaser.GameObjects.Layer) {
    this.hud = scene.add.graphics();
    const text = (): Phaser.GameObjects.Text =>
      scene.add.text(0, 0, "", { fontFamily: HUD_FONT, fontStyle: HUD_WEIGHT, color: COLORS.hud, stroke: INK.stroke, strokeThickness: 4 });
    this.healthText = text().setOrigin(0, 0.5);
    this.statusText = text().setOrigin(0, 0.5);
    this.ammoText = text().setOrigin(0, 1);
    this.reserveText = text().setOrigin(0, 1).setColor(INK.muted);
    this.hudGun = scene.add.image(0, 0, "gun-pistol");
    const swapIcon = scene.add.image(0, 0, "gun-pistol").setVisible(false);
    this.roundText = text().setOrigin(0.5).setColor(INK.slimeDark).setStroke(INK.slimeDark, 0);
    this.pointsText = text().setOrigin(0, 0.5).setColor(INK.gold);
    this.leftText = text().setOrigin(0, 0.5);
    this.leftIcon = scene.add.image(0, 0, "face");
    scene.textures.get("face").setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.bossText = text().setOrigin(0.5, 0).setAlign("center").setVisible(false);
    this.bannerText = text().setOrigin(0.5).setAlign("center");
    this.bannerBody = text().setOrigin(0.5, 0).setAlign("center").setVisible(false);
    this.promptText = text().setOrigin(0.5, 1).setAlign("center");
    this.logText = text().setOrigin(0.5, 0).setAlign("left").setVisible(false);
    for (const letter of COMPASS_LETTERS) this.compassLabels.push(text().setOrigin(0.5).setText(letter.letter).setVisible(false));
    this.pause = new PauseMenu(scene, this.bannerText, this.bannerBody, this.logText, text);
    for (let n = 0; n < 10; n += 1) this.popups.push({ text: text().setOrigin(0.5).setVisible(false), x: 0, y: 0, life: 0 });
    this.controlsArt = new TouchControls(scene, swapIcon, {
      reload: text().setOrigin(0.5),
      swap: text().setOrigin(0.5),
      use: text().setOrigin(0.5).setText("USE"),
      melee: text().setOrigin(0.5).setText("KNIFE"),
      grenade: text().setOrigin(0.5),
    });
    layer.add([
      this.hud,
      this.healthText,
      this.statusText,
      this.ammoText,
      this.reserveText,
      this.hudGun,
      swapIcon,
      this.roundText,
      this.pointsText,
      this.leftText,
      this.leftIcon,
      this.bossText,
      this.bannerText,
      this.bannerBody,
      this.promptText,
      this.logText,
      ...this.pause.objects,
      ...this.compassLabels,
      ...this.popups.map((popup) => popup.text),
      ...this.controlsArt.objects,
    ]);
  }

  /** Puts the text where `layoutNow` says. */
  place(): void {
    const { u, width, height, insets } = this.scene.layoutNow;
    const box = this.hudBoxes();
    this.healthText.setFontSize(Math.round(10 * u)).setStroke(INK.slimeDark, Math.round(3 * u)).setPosition(box.bar.x + 8 * u, box.bar.y + box.bar.h / 2 + 1 * u);
    this.hudGun.setPosition(box.gun.x + 15 * u, box.gun.y + 11 * u);
    this.ammoText.setFontSize(Math.round(18 * u)).setOrigin(0, 0.5).setPosition(box.gun.x + 36 * u, box.gun.y + 11 * u);
    this.reserveText.setFontSize(Math.round(10 * u)).setOrigin(0, 0.5);
    this.statusText.setFontSize(Math.round(10 * u)).setPosition(box.bar.x, box.gun.y + 38 * u);
    this.roundText.setFontSize(Math.round(18 * u)).setPosition(box.badge.x, box.badge.y + 1 * u);
    this.pointsText.setFontSize(Math.round(14 * u)).setPosition(box.round.x + 55 * u, box.round.y + 10 * u);
    this.leftIcon.setDisplaySize(14 * u, 14 * u).setPosition(box.round.x + 45 * u, box.round.y + 27 * u);
    this.leftText.setFontSize(Math.round(11 * u)).setPosition(box.round.x + 55 * u, box.round.y + 27 * u);
    this.bossText.setFontSize(Math.round(12 * u)).setPosition(width / 2, insets.top + 32 * u);
    this.bannerText.setPosition(width / 2, height * 0.3);
    this.promptText.setFontSize(Math.round(14 * u)).setPosition(width / 2, height - insets.bottom - 18 * u);
    this.logText.setFontSize(Math.round(13 * u)).setWordWrapWidth(Math.min(width * 0.7, 560 * u)).setPosition(width / 2, insets.top + 64 * u);
    this.controlsArt.place();
  }

  draw(): void {
    const g = this.hud;
    const { status, wave } = this.scene.sim;
    const player = this.scene.me;
    const weapon = currentWeapon(this.scene.me);
    const { u, width, height, insets } = this.scene.layoutNow;
    const box = this.hudBoxes();
    g.clear();

    const ratio = Math.max(0, player.health / player.maxHealth);
    drawGlossBar(g, box.bar.x, box.bar.y, box.bar.w, box.bar.h, ratio, healthTone(ratio), u);
    this.healthText.setText(`HP ${Math.ceil(player.health)}`);

    const ammo = player.ammo[player.weaponIndex];
    const reserve = player.reserve[player.weaponIndex];
    const gunId = weapon.id;
    const art = GUN_ART[gunId];
    this.hudGun.setTexture(`gun-${gunId}`).setScale(Math.min((30 * u) / (art?.w ?? 30), (16 * u) / (art?.h ?? 12)));
    const charged = weapon.trait?.cooldown !== undefined;
    const empty = charged ? player.reloadLeft > 0 : ammo <= 0 && reserve <= 0;
    const ammoShown = charged ? `${Math.round((Math.max(0, ammo) / weapon.magazineSize) * 100)}` : String(ammo);
    const reserveShown = charged ? (empty ? "COOLING" : "% CHARGE") : empty ? "NO AMMO" : `/ ${reserve}`;
    this.ammoText.setText(ammoShown).setColor(empty ? INK.hot : COLORS.hud).setAlpha(player.reloadLeft > 0 ? 0.45 : 1);
    this.reserveText.setText(reserveShown).setColor(empty ? INK.hot : INK.muted).setPosition(this.ammoText.x + this.ammoText.width + 4 * u, this.ammoText.y + 2 * u);
    const pipX = this.reserveText.x + this.reserveText.width + 14 * u;
    for (let n = 0; n < GRENADES.carry; n += 1) {
      const have = n < player.grenades;
      g.fillStyle(have ? 0xcfe3a8 : 0xffffff, have ? 0.95 : 0.18);
      g.fillCircle(pipX + n * 8 * u, box.gun.y + 11 * u, 2.8 * u);
    }
    if (player.reloadLeft > 0) {
      const progress = 1 - player.reloadLeft / weapon.reloadDuration;
      drawGlossBar(g, box.bar.x, box.gun.y + 25 * u, box.bar.w, 4 * u, progress, { light: 0xfff3a0, mid: 0xffe066, deep: 0xd9a441 }, u);
    } else if (charged && ammo < weapon.magazineSize) {
      drawGlossBar(g, box.bar.x, box.gun.y + 25 * u, box.bar.w, 4 * u, Math.max(0, ammo) / weapon.magazineSize, { light: 0xfff0d0, mid: 0xff9a2a, deep: 0xd05a10 }, u);
    }

    const boss = status === "playing" ? this.scene.sim.enemies.find((enemy) => enemyDef(enemy.defId).boss && enemy.act?.mode !== "dormant") : undefined;
    const sleeping = this.scene.sim.enemies.some((enemy) => enemy.guard === undefined && enemy.act?.mode === "dormant");
    const parts: string[] = [];
    if (this.scene.sim.instaLeft > 0) parts.push(`INSTA-KILL ${Math.ceil(this.scene.sim.instaLeft)}s`);
    if (this.scene.sim.doubleLeft > 0) parts.push(`DOUBLE POINTS ${Math.ceil(this.scene.sim.doubleLeft)}s`);
    if (this.scene.sim.egg.stage === "lockdown") parts.push(`LOCKDOWN ${Math.ceil(this.scene.sim.egg.left)}s`);
    else if (this.scene.sim.egg.stage === "boss" && sleeping) parts.push("THE FOREMAN WAITS IN THE EAST YARD");
    else if (this.scene.sim.egg.stage === "boss" && !boss) parts.push("SOMETHING IS COMING");
    else if (this.scene.sim.egg.stage === "done" && this.scene.sim.arena.egg?.exit) parts.push("THE BUS IS RUNNING");
    else if (this.scene.sim.egg.fuses.length > 0 && this.scene.sim.egg.stage === "hunting") {
      const total = this.scene.sim.arena.egg?.fuses.length ?? 0;
      parts.push(this.scene.sim.egg.fuses.length >= total ? "ALL FUSES FOUND: START THE GENERATOR" : `FUSES ${this.scene.sim.egg.fuses.length}/${total}`);
    }
    if (this.scene.sim.logs.length > 0) parts.push(`NOTES ${this.scene.sim.logs.length}/${this.scene.sim.arena.logs?.length ?? 0}`);
    if (player.perks.length > 0) parts.push(player.perks.map((id) => PERKS[id].name.toUpperCase()).join(" · "));
    if (this.scene.hint.left > 0) parts.push(this.scene.hint.text);
    if (this.scene.showFps) parts.push(`${Math.round(this.scene.game.loop.actualFps)} fps${this.scene.lowQuality ? " low" : ""}`);
    this.statusText.setText(parts.join("  ·  "));
    const alarm = (this.scene.hint.left > 0 && this.scene.hint.text === "NOT ENOUGH POINTS") || this.scene.sim.egg.stage === "lockdown" || this.scene.sim.instaLeft > 0;
    this.statusText.setColor(alarm ? INK.hot : this.scene.sim.doubleLeft > 0 ? "#ffe066" : INK.slime);

    drawBadge(g, box.badge.x, box.badge.y, box.badge.r, u);
    const number = Math.max(1, wave.number);
    this.roundText.setText(String(number)).setFontSize(Math.round((number > 99 ? 11 : number > 9 ? 15 : 18) * u));
    g.fillStyle(GOLD, 1);
    g.fillCircle(box.round.x + 45 * u, box.round.y + 10 * u, 5 * u);
    g.fillStyle(0xb8862b, 1);
    g.fillCircle(box.round.x + 45 * u, box.round.y + 10 * u, 2.2 * u);
    this.pointsText.setText(String(this.scene.me.points));
    const left = wave.queue.length + this.scene.sim.enemies.filter((enemy) => enemy.act?.mode !== "dormant").length;
    this.leftText.setText(left === 0 && wave.breakLeft > 0 ? `Next in ${Math.ceil(wave.breakLeft)}s` : `${left} left`);

    if (boss) {
      const barWidth = Math.min(width * 0.3, 260 * u);
      const x = width / 2 - barWidth / 2;
      const y = insets.top + 50 * u;
      const tone = boss.act?.mode === "windup" ? { light: 0xff8a7a, mid: 0xff3b30, deep: 0xa81616 } : HOT;
      drawGlossBar(g, x, y, barWidth, 10 * u, Math.max(0, boss.health / boss.maxHealth), tone, u);
      this.bossText.setText(enemyDef(boss.defId).boss?.title ?? "").setColor(INK.hot).setVisible(true);
    } else this.bossText.setVisible(false);

    if (this.scene.reading.left > 0 && status === "playing") {
      const fade = Math.min(1, this.scene.reading.left);
      this.logText.setText(`${this.scene.reading.title.toUpperCase()}\n\n${this.scene.reading.text}`).setVisible(true).setAlpha(fade);
      const b = this.logText.getBounds();
      const note = new Phaser.Geom.Rectangle(b.x - 14 * u, b.y - 10 * u, b.width + 28 * u, b.height + 20 * u);
      this.noteBox = note;
      g.fillStyle(PLUM.panel, 0.9 * fade);
      g.fillRoundedRect(note.x, note.y, note.width, note.height, 12 * u);
      g.lineStyle(1.5 * u, SLIME.glow, 0.7 * fade);
      g.strokeRoundedRect(note.x, note.y, note.width, note.height, 12 * u);
      const cx = b.x + b.width;
      const cy = b.y - 10 * u + 14 * u;
      g.fillStyle(HOT.mid, 0.95 * fade);
      g.fillCircle(cx, cy, 11 * u);
      g.lineStyle(2.5 * u, 0xffffff, fade);
      g.lineBetween(cx - 5 * u, cy - 5 * u, cx + 5 * u, cy + 5 * u);
      g.lineBetween(cx + 5 * u, cy - 5 * u, cx - 5 * u, cy + 5 * u);
    } else {
      this.logText.setVisible(false);
      this.noteBox = null;
    }

    this.drawPrompt();

    const ended = status !== "playing";
    const card = ended || this.scene.manualPause;
    let title = "";
    let body = "";
    this.pause.hide();
    const found = this.scene.manualPause ? collectedLogs(this.scene.sim) : [];
    const openNote = this.pause.view === "note" ? found.find((entry) => entry.id === this.pause.noteId) : undefined;
    if (this.scene.manualPause && this.pause.view === "note" && !openNote) this.pause.view = "list";
    if (this.scene.manualPause) {
      if (openNote) title = openNote.title.toUpperCase();
      else if (this.pause.view === "list") title = "NOTES";
      else {
        title = "PAUSED";
        body = `${this.scene.touch ? "Tap" : "Press P or click"} to resume`;
      }
    } else if (ended) {
      const record = this.scene.result?.newBest ? "NEW BEST ROUND!\n" : this.scene.result?.newBestScore ? "NEW BEST SCORE!\n" : "";
      const again = this.scene.net ? "Exit to leave the party" : `${this.scene.touch ? "Tap" : "Press R or click"} to try again`;
      const shown = this.scene.runMedals.slice(0, 3).join(", ");
      const medals = this.scene.runMedals.length > 0 ? `Medals: ${shown}${this.scene.runMedals.length > 3 ? ` +${this.scene.runMedals.length - 3} more` : ""}\n` : "";
      title = `YOU SURVIVED ${Math.max(0, wave.number - 1)} ROUND${wave.number === 2 ? "" : "S"}`;
      body = `${record}Round ${wave.number}  ·  ${this.scene.sim.score} pts  ·  ${this.scene.sim.kills} down\n${Math.round(accuracy(this.scene.sim) * 100)}% accuracy\n${medals}Best: round ${this.scene.progress.bestWave}  ·  ${this.scene.progress.bestScore} pts\n${again}`;
    } else if (this.scene.banner.left > 0) {
      title = this.scene.banner.text;
    }
    const titleSize = card ? (this.scene.manualPause ? (this.pause.view === "menu" ? 34 : 24) : 30) : this.scene.banner.size ?? 28;
    this.bannerText
      .setText(title)
      .setColor(titleSize <= 20 && !card ? INK.pale : INK.slime)
      .setFontSize(Math.round(titleSize * u))
      .setStroke(titleSize <= 20 && !card ? INK.stroke : INK.slimeDark, Math.round(titleSize * 0.22 * u))
      .setAlpha(card ? 1 : Math.min(1, this.scene.banner.left * 2));
    if (card) {
      g.fillStyle(0x000000, 0.5);
      g.fillRect(0, 0, width, height);
      if (this.scene.manualPause && this.pause.view !== "menu") {
        this.pause.drawNotes(g, found, openNote);
      } else {
        this.bannerBody.setText(body).setFontSize(Math.round(15 * u)).setStroke(INK.stroke, Math.round(3 * u)).setVisible(true);
        const tb = this.bannerText.getBounds();
        const bb = this.bannerBody.getBounds();
        const gap = 6 * u;
        const pill = this.scene.manualPause && this.scene.sim.logs.length > 0 ? PAUSE_ROW * u + 10 * u : 0;
        const total = tb.height + gap + bb.height + pill;
        const top = height / 2 - total / 2;
        this.bannerText.setOrigin(0.5, 0).setPosition(width / 2, top);
        this.bannerBody.setPosition(width / 2, top + tb.height + gap);
        const w = Math.max(tb.width, bb.width, pill > 0 ? 190 * u : 0) + 56 * u;
        drawPanel(g, width / 2 - w / 2, top - 20 * u, w, total + 40 * u, 18 * u, u, SLIME.glow, 0.94);
        if (pill > 0) this.pause.button(g, 0, "notes", `NOTES (${this.scene.sim.logs.length})`, width / 2 - 95 * u, top + total - PAUSE_ROW * u, 190 * u, PAUSE_ROW * u);
      }
    } else {
      this.bannerBody.setVisible(false);
      this.bannerText.setOrigin(0.5).setPosition(width / 2, height * 0.3);
    }
    for (const label of this.compassLabels) label.setVisible(false);
    if (status === "playing" && !this.scene.manualPause) this.drawCompass(g);
    if (status === "playing" && !this.scene.manualPause && !this.scene.net) {
      const p = this.scene.layoutNow.pauseHome;
      g.fillStyle(0xffffff, 0.7);
      g.fillRoundedRect(p.x - 6 * u, p.y - 7 * u, 4 * u, 14 * u, 1.5 * u);
      g.fillRoundedRect(p.x + 2 * u, p.y - 7 * u, 4 * u, 14 * u, 1.5 * u);
    }

    this.drawVignette(g);
    this.drawPointers(g);

    this.controlsArt.draw(g, gunId, art, status === "playing");
  }

  private hudBoxes(): { bar: Rect; gun: Point; round: Rect; badge: Point & { r: number } } {
    const { u, width, insets } = this.scene.layoutNow;
    const bar = { x: insets.left + 12 * u, y: insets.top + 8 * u, w: 150 * u, h: 13 * u };
    const right = width - insets.right - 46 * u;
    const round = { x: right - 128 * u, y: insets.top + 6 * u, w: 128 * u, h: 36 * u };
    return { bar, gun: { x: bar.x, y: bar.y + bar.h + 6 * u }, round, badge: { x: round.x + 17 * u, y: round.y + round.h / 2, r: 16 * u } };
  }

  private drawCompass(g: Phaser.GameObjects.Graphics): void {
    const { u, pauseHome } = this.scene.layoutNow;
    const cx = pauseHome.x;
    const cy = pauseHome.y + 50 * u;
    const plate = 19 * u;
    g.fillStyle(PLUM.panel, 0.62);
    g.fillCircle(cx, cy, plate);
    g.lineStyle(1.2 * u, SLIME.glow, 0.45);
    g.strokeCircle(cx, cy, plate);
    g.fillStyle(HOT.mid, 0.95);
    g.fillTriangle(cx, cy - plate - 1 * u, cx - 3 * u, cy - plate + 4 * u, cx + 3 * u, cy - plate + 4 * u);
    COMPASS_LETTERS.forEach((entry, index) => {
      this.compassLabels[index]
        .setFontSize(Math.round(9 * u))
        .setColor(entry.letter === "N" ? INK.hot : INK.pale)
        .setStroke(INK.stroke, Math.round(2 * u))
        .setPosition(cx + entry.dx * 11 * u, cy + entry.dy * 11 * u)
        .setVisible(true);
    });
  }

  private drawVignette(g: Phaser.GameObjects.Graphics): void {
    const { status } = this.scene.sim;
    const player = this.scene.me;
    if (status !== "playing") return;
    const ratio = player.health / player.maxHealth;
    const low = Math.max(0, 1 - ratio / 0.4);
    const bite = player.hurt > 0 ? player.hurt / 0.15 : 0;
    const strength = Math.max(low * (0.6 + 0.25 * Math.sin(this.scene.time.now / 140)), bite * 0.55);
    if (strength < 0.03) return;
    const { u, width, height } = this.scene.layoutNow;
    for (let n = 0; n < 6; n += 1) {
      const t = (8 + n * 12) * u;
      g.fillStyle(0xff2020, strength * 0.1);
      g.fillRect(0, 0, width, t);
      g.fillRect(0, height - t, width, t);
      g.fillRect(0, t, t, height - t * 2);
      g.fillRect(width - t, t, t, height - t * 2);
    }
  }

  private drawPrompt(): void {
    const near = this.scene.nearby;
    if (!near || this.scene.sim.status !== "playing") {
      this.promptText.setVisible(false);
      return;
    }
    const { u } = this.scene.layoutNow;
    const what =
      near.kind === "repair" || near.kind === "revive"
        ? `HOLD ${this.scene.touch ? "USE" : "E"} TO ${near.kind === "repair" ? "REBUILD" : "REVIVE"}`
        : `${this.scene.touch ? "TAP USE" : "PRESS E"} · ${near.label.toUpperCase()}${near.cost > 0 ? `  ${near.cost}` : ""}`;
    this.promptText.setText(what).setVisible(true).setColor(near.affordable ? INK.gold : INK.hot).setStroke(INK.stroke, Math.round(3 * u));
    const b = this.promptText.getBounds();
    drawPanel(this.hud, b.x - 16 * u, b.y - 2 * u, b.width + 32 * u, b.height + 4 * u, (b.height + 4 * u) / 2, u, near.affordable ? GOLD : HOT.mid, 0.86);
  }

  private drawPointers(g: Phaser.GameObjects.Graphics): void {
    if (this.scene.sim.status !== "playing" || this.scene.sim.secret) return;
    const { u, width, height, insets } = this.scene.layoutNow;
    const margin = 22 * u;
    const left = insets.left + margin;
    const right = width - insets.right - margin;
    const top = insets.top + margin;
    const bottom = height - insets.bottom - margin;
    const cx = width / 2;
    const cy = height / 2;

    const point = (world: Point, color: number, alpha: number): void => {
      const at = this.scene.worldToScreen(world.x, world.y);
      if (at.x >= left && at.x <= right && at.y >= top && at.y <= bottom) return;
      const dx = at.x - cx;
      const dy = at.y - cy;
      const scale = Math.min((dx >= 0 ? right - cx : cx - left) / Math.max(1, Math.abs(dx)), (dy >= 0 ? bottom - cy : cy - top) / Math.max(1, Math.abs(dy)));
      const x = cx + dx * scale;
      const y = cy + dy * scale;
      const length = Math.hypot(dx, dy) || 1;
      const ux = dx / length;
      const uy = dy / length;
      g.fillStyle(color, alpha);
      g.fillTriangle(
        x + ux * 9 * u,
        y + uy * 9 * u,
        x - ux * 5 * u - uy * 7 * u,
        y - uy * 5 * u + ux * 7 * u,
        x - ux * 5 * u + uy * 7 * u,
        y - uy * 5 * u - ux * 7 * u,
      );
    };

    for (const { enemy, strength } of this.scene.sensed) point(enemy.pos, POINTER, 0.85 * strength);
    for (const pickup of this.scene.sim.pickups) point(pickup.pos, PICKUP_COLORS[pickup.kind], 0.9);
  }

  popup(at: Point, label: string, color: string, size: number): void {
    const free = this.popups.find((entry) => entry.life <= 0) ?? this.popups.reduce((oldest, entry) => (entry.life < oldest.life ? entry : oldest));
    free.x = at.x;
    free.y = at.y;
    free.life = 0.9;
    free.text.setText(label).setColor(color).setFontSize(Math.round(size * this.scene.layoutNow.u)).setVisible(true);
  }

  updatePopups(frame: number): void {
    for (const entry of this.popups) {
      if (entry.life <= 0) continue;
      entry.life -= frame;
      if (entry.life <= 0) {
        entry.text.setVisible(false);
        continue;
      }
      entry.y -= 38 * frame;
      const at = this.scene.worldToScreen(entry.x, entry.y);
      entry.text.setPosition(at.x, at.y).setAlpha(Math.min(1, entry.life * 3));
    }
  }

  clearPopups(): void {
    for (const entry of this.popups) {
      entry.life = 0;
      entry.text.setVisible(false);
    }
  }
}
