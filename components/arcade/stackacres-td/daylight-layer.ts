import { inView, type CityView } from "./city-view";
import Phaser from "phaser4";
import { gameHourAt } from "@/lib/stackacres/clock";
import { brightness, daylightAt, easedTowards, indoorDaylightAt, indoorOvercastAt, lightsAt, litLevel, mixLight, overcastAt, tintColor, WEATHER_TURN_MS, type Daylight } from "@/lib/stackacres-td/daylight";
import { emberAt, mothAt, mothsOut } from "@/lib/stackacres-td/ambient";
import { castOn, gloomOf, gradeOf, mixGrade, NO_GRADE, sunHour, type Grade, type Sky } from "@/lib/stackacres-td/sky";
import { NightWindows } from "./night-windows";
import { lampHidden, type Cover } from "@/lib/stackacres-td/window-glass";
import { BEYOND, type PropSpec } from "./scene-settings";

/** A light that glows round its own flame. A window does not: its glass is lit instead. */
type GlowKind = "lamp" | "lantern";

export type LightPoint =
  /** `drop` is how far below the light meets the ground, when the map knows it is not a street lamp's height. */
  | { kind: GlowKind | "window"; x: number; y: number; drop?: number }
  | { kind: "sun"; x: number; y: number; frame: string; scale: number };

export const DAYLIGHT_DEPTH = 9_000;
const SUNBEAM_DEPTH = -9;
const SUNBEAM_ALPHA = 0.85;
const SAMPLE_MS = 1000;
/** How far the tint runs past a room, whose surround is the dark backdrop. */
const INDOOR_MARGIN = 160;

/** How far below a lamp's head its light meets the ground, and how wide it lies there. */
const POOL_DROP = { outdoors: 40, indoors: 8 };
const POOL_WIDTH = { outdoors: 72, indoors: 80 };

const INDOOR_LAMP_GLOW = 0.55;
/** Street lamps come on close together, as off one timer, a little after the first windows. */
const LAMP_LIGHTS = { early: 0.28, late: 0.42 };
const MOTHS_PER_LAMP = 2;
const MOTH_COLOUR = 0xfff0c4;
const EMBERS_PER_FIRE = 3;
const EMBER_COLOUR = 0xffd98a;

const GLOW: Record<GlowKind, { frame: string; alpha: number; flicker: number }> = {
  lamp: { frame: "glow_lamp", alpha: 1, flicker: 0.08 },
  lantern: { frame: "glow_lamp", alpha: 1, flicker: 0.12 },
};

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

export class DaylightLayer {
  private overlay: Phaser.GameObjects.Rectangle | null = null;
  private glows: { image: Phaser.GameObjects.Image; kind: GlowKind; strength: number; seed: number; head: { x: number; y: number }; foot?: number; wake: number | null; moths: Phaser.GameObjects.Rectangle[]; embers: Phaser.GameObjects.Rectangle[] }[] = [];
  /** Glows of lamps and fires the player set out, which come and go while the map stays up. */
  private placed: { glow: Phaser.GameObjects.Image; pool: Phaser.GameObjects.Image }[] = [];
  private sunbeams: Phaser.GameObjects.Image[] = [];
  private override: number | null = null;
  private source: () => number = () => gameHourAt(Date.now(), 0);
  private light: Daylight = daylightAt(12);
  private sampledAt = Number.NEGATIVE_INFINITY;
  private readonly webgl: boolean;
  private indoor = false;
  private rainy = false;
  /** How far the rain has come on, from 0 to 1: the light follows it and does not jump. */
  private rain = 0;
  private lastMs = 0;
  /** How far the lamps are turned up under today's cloud, when it is wet. */
  private gloom = gloomOf("rain");
  private season = 0;
  /** The cast the season and the sky give the light outdoors. It turns from one to the next as the weather does. */
  private grade: { from: Grade; to: Grade; t: number } = { from: NO_GRADE, to: NO_GRADE, t: 1 };
  private readonly windows: NightWindows;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {
    this.webgl = scene.sys.game.renderer.type === Phaser.WEBGL;
    this.windows = new NightWindows(scene, keep, DAYLIGHT_DEPTH + 1);
  }

  build(
    mapWidth: number,
    mapHeight: number,
    lights: readonly LightPoint[],
    indoor: boolean,
    propsKey: string,
    props: readonly PropSpec[],
    alphaOf: (prop: PropSpec) => number,
    sleepy: (building: PropSpec) => boolean = () => false,
  ): void {
    this.indoor = indoor;
    // Outdoors the forest runs `BEYOND` past the map and a zoomed-out view shows it, so the tint goes as far.
    const margin = indoor ? INDOOR_MARGIN : BEYOND;
    this.overlay = this.keep(
      this.scene.add.rectangle(-margin, -margin, mapWidth + margin * 2, mapHeight + margin * 2, 0xffffff).setOrigin(0, 0).setDepth(DAYLIGHT_DEPTH),
    );
    if (this.webgl) this.overlay.setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.glows = [];
    this.placed = [];
    this.sunbeams = [];
    const atlas = this.scene.textures.exists(propsKey) ? this.scene.textures.get(propsKey) : null;
    this.windows.build(lights, props, propsKey, alphaOf, sleepy);
    lights.forEach((light, i) => {
      if (light.kind === "sun") {
        if (!atlas?.has(light.frame)) return;
        this.sunbeams.push(
          this.keep(
            this.scene.add
              .image(light.x, light.y, propsKey, light.frame)
              .setOrigin(0, 0)
              .setScale(light.scale)
              .setDepth(SUNBEAM_DEPTH)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setAlpha(0),
          ),
        );
        return;
      }
      // Windows are lit pane by pane, by the glass in the building's own picture. One with no glass to light stays
      // dark: an orb hung on the wall would be light with nothing to come from.
      if (light.kind === "window") return;
      // Indoors a lamp's glow often has no lamp drawn under it, so it is left to the pool to say where the light is.
      this.addGlow(light.kind, light.x, light.y, i * 1.7, indoor && light.kind === "lamp" ? INDOOR_LAMP_GLOW : 1);
      this.addPool(light.x, light.y, light.drop === undefined ? undefined : light.y + light.drop - 1);
    });
    this.resample();
  }

  /** A lamp on the map is known only by its head; one the player set down says where it stands. */
  private addPool(x: number, y: number, foot?: number): Phaser.GameObjects.Image {
    const where = this.indoor ? "indoors" : "outdoors";
    return this.windows.addPool(x, foot === undefined ? y + POOL_DROP[where] : foot + 1, POOL_WIDTH[where], undefined, this.wakeAt(x, y));
  }

  /** When a light at this spot comes on of an evening. Indoors they follow the lamps as one. */
  private wakeAt(x: number, y: number): number | null {
    return this.indoor ? null : lightsAt(x, y, LAMP_LIGHTS.early, LAMP_LIGHTS.late);
  }

  private addGlow(kind: GlowKind, x: number, y: number, seed: number, strength = 1, foot?: number, fire = false): Phaser.GameObjects.Image {
    const image = this.keep(this.scene.add.image(0, 0, "common", GLOW[kind].frame));
    image
      .setOrigin(0, 0)
      .setPosition(x - Math.floor(image.width / 2), y - Math.floor(image.height / 2))
      .setDepth(DAYLIGHT_DEPTH + 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);
    // Street lamps draw moths. Fires and lanterns would singe them, and nothing flies indoors.
    const moths =
      kind === "lamp" && !this.indoor
        ? Array.from({ length: MOTHS_PER_LAMP }, () =>
            this.keep(this.scene.add.rectangle(x, y, 1, 1, MOTH_COLOUR).setDepth(DAYLIGHT_DEPTH + 2).setVisible(false)),
          )
        : [];
    const embers = fire
      ? Array.from({ length: EMBERS_PER_FIRE }, () =>
          this.keep(this.scene.add.rectangle(x, y, 1, 1, EMBER_COLOUR).setDepth(DAYLIGHT_DEPTH + 2).setVisible(false)),
        )
      : [];
    this.glows.push({ image, kind, strength, seed, head: { x, y }, foot, wake: this.wakeAt(x, y), moths, embers });
    return image;
  }

  /** `foot` is where the piece stands, so that something taller set down in front of it can hide its light. */
  setPlacedLights(lights: readonly { kind: GlowKind; x: number; y: number; foot: number; fire?: boolean }[]): void {
    if (lights.length === 0 && this.placed.length === 0) return;
    const gone = new Set(this.placed.map(({ glow }) => glow));
    for (const { image, moths, embers } of this.glows) if (gone.has(image)) for (const speck of [...moths, ...embers]) speck.destroy();
    this.glows = this.glows.filter(({ image }) => !gone.has(image));
    for (const { glow, pool } of this.placed) {
      glow.destroy();
      this.windows.removePool(pool);
    }
    // Seeded by where it stands, so moving one lamp leaves the others' flicker alone.
    this.placed = lights.map(({ kind, x, y, foot, fire }) => ({
      glow: this.addGlow(kind, x, y, x * 0.13 + y * 0.29, 1, foot, fire),
      pool: this.addPool(x, y, foot),
    }));
    this.resample();
  }

  hour(): number {
    return this.override ?? this.source();
  }

  /** The hour by the sun: the clock's, drawn in or let out for the season's length of day. Light follows this. */
  sunHour(): number {
    return sunHour(this.hour(), this.season);
  }

  setSource(source: () => number): void {
    this.source = source;
    this.resample();
  }

  setOverride(hour: number | null): void {
    this.override = hour;
    this.resample();
  }

  /** A rainy day: cooler and greyer outdoors, and lamps come on early. It turns over a few seconds, or at once with
   *  `snap`, as on walking into a place where it is already raining. */
  setRainy(rainy: boolean, snap = false): void {
    this.rainy = rainy;
    if (snap) this.rain = rainy ? 1 : 0;
    this.resample();
  }

  /** The day's sky and season, for the cast of the light outdoors. It turns over a few seconds, or at once with
   *  `snap`. */
  setSky(sky: Sky, season: number, snap = false): void {
    this.gloom = gloomOf(sky);
    this.season = season;
    const to = gradeOf(sky, season);
    const now = mixGrade(this.grade.from, this.grade.to, this.grade.t);
    this.grade = { from: now, to, t: snap ? 1 : 0 };
    this.resample();
  }

  /** How far the rain has come on, for the layers that fade with it. */
  rainLevel(): number {
    return this.rain;
  }

  resample(): void {
    this.sampledAt = Number.NEGATIVE_INFINITY;
  }

  update(timeMs: number, reducedMotion: boolean, inFront: () => readonly Cover[], view?: CityView): void {
    if (!this.overlay) return;
    if (this.rain !== (this.rainy ? 1 : 0)) {
      this.rain = reducedMotion ? (this.rainy ? 1 : 0) : easedTowards(this.rain, this.rainy, Math.min(100, timeMs - this.lastMs), WEATHER_TURN_MS);
      this.resample();
    }
    if (this.grade.t < 1) {
      this.grade.t = reducedMotion ? 1 : easedTowards(this.grade.t, true, Math.min(100, timeMs - this.lastMs), WEATHER_TURN_MS);
      this.resample();
    }
    this.lastMs = timeMs;
    if (timeMs - this.sampledAt >= SAMPLE_MS) {
      this.sampledAt = timeMs;
      this.light = this.indoor ? indoorDaylightAt(this.sunHour()) : daylightAt(this.sunHour());
      if (this.rain > 0) this.light = mixLight(this.light, this.indoor ? indoorOvercastAt(this.light) : overcastAt(this.light, this.gloom), this.rain);
      if (!this.indoor) this.light = castOn(this.light, mixGrade(this.grade.from, this.grade.to, this.grade.t));
      if (this.webgl) this.overlay.setFillStyle(tintColor(this.light), 1);
      else this.overlay.setFillStyle(0x1c2350, (1 - brightness(this.light)) * 0.9);
      for (const beam of this.sunbeams) beam.setAlpha((1 - this.light.lamps) * SUNBEAM_ALPHA);
    }
    this.windows.update(this.light.lamps, this.hour(), inFront, view);
    if (view && this.light.lamps === 0) {
      if (this.sampledAt === timeMs) {
        for (const glow of this.glows) {
          glow.image.setVisible(false);
          for (const speck of [...glow.moths, ...glow.embers]) speck.setVisible(false);
        }
      }
      return;
    }
    let covers: readonly Cover[] | null = null;
    const flying = reducedMotion ? 0 : mothsOut(this.light.lamps, this.rainy);
    for (const glow of this.glows) {
      let shown = true;
      if (glow.foot !== undefined && this.light.lamps > 0) {
        covers ??= inFront();
        if (lampHidden(glow.head, glow.foot, covers)) {
          glow.image.setAlpha(0);
          shown = false;
        }
      }
      if (shown && view) {
        const { image } = glow;
        image.setVisible(inView(view, image.x, image.y, image.width, image.height));
        shown = image.visible;
      }
      glow.moths.forEach((moth, i) => {
        moth.setVisible(shown && flying > 0);
        if (!moth.visible) return;
        moth.setAlpha(flying);
        const { dx, dy } = mothAt(glow.seed + i * 2.6, timeMs);
        moth.setPosition(Math.round(glow.head.x + dx), Math.round(glow.head.y + dy));
      });
      // Sparks show against the dark; by day the flames are enough.
      const sparking = shown && !reducedMotion && !this.rainy && this.light.lamps >= 0.3;
      glow.embers.forEach((ember, i) => {
        ember.setVisible(sparking);
        if (!sparking) return;
        const { dx, dy, alpha } = emberAt(glow.seed + i * 1.37, timeMs);
        ember.setPosition(Math.round(glow.head.x + dx), Math.round(glow.head.y - 3 + dy)).setAlpha(alpha * this.light.lamps);
      });
      if (!shown) continue;
      const spec = GLOW[glow.kind];
      const flicker =
        reducedMotion || spec.flicker === 0
          ? 0
          : spec.flicker * Math.abs(Math.sin(timeMs / 170 + glow.seed) * Math.sin(timeMs / 530 + glow.seed * 3));
      const level = glow.wake === null ? this.light.lamps : litLevel(this.light.lamps, glow.wake);
      glow.image.setAlpha(level * spec.alpha * glow.strength * (1 - flicker));
    }
  }
}
