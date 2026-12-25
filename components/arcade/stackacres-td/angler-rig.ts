import Phaser from "phaser";
import { fishFlight, fishFrame } from "@/lib/stackacres-td/fish-catch";
import { advanceAngling, startAngling, type Angling } from "@/lib/stackacres-td/angling";
import { BRING_IN_FRAMES, FIGHT, REST_FRAME_MS, TENSION_FRAME_MS, rodTipOn, type RodBeat } from "@/lib/stackacres-td/fishing-cast";
import type { Dir } from "@/lib/stackacres-td/npc-routine";

/** Over the water and the people on it. */
const DEPTH = 900;
const FLOAT_RGB = 0xd8564a;
const LINE_RGB = 0xe9e2cc;
/** How high a landed fish is held over their head. */
const HELD_ABOVE = 36;

export interface Fisher {
  name: string;
  x: number;
  y: number;
  facing: Dir;
  sprite: Phaser.GameObjects.Sprite;
}

interface Run {
  angling: Angling;
  facing: "left" | "right";
  fish: Phaser.GameObjects.Image | null;
  /** The fishing frame they are on, which says where the rod ends. */
  pose: { beat: RodBeat; index: number };
  /** Where the float lands, once cast. */
  landing: { x: number; y: number };
}

/**
 * The townsfolk who fish (lib/stackacres-td/angling.ts has their beats): each casts, watches the float, and
 * either lands a fish and holds it up or loses it, then casts again. This drives their sprite frame by
 * frame while they are at it, and draws the line, the float and a ring on the water at a bite. Everyone
 * else's animation is the walkers' (npc-walkers.ts).
 */
export class AnglerRig {
  private runs = new Map<string, Run>();
  private gfx: Phaser.GameObjects.Graphics | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
    private readonly random: () => number = Math.random,
  ) {}

  /** The area changed: everything drawn for the old one is gone. */
  reset(): void {
    this.runs.clear();
    this.gfx = null;
  }

  update(now: number, fishers: readonly Fisher[], reducedMotion: boolean): void {
    const here = new Set(fishers.map((fisher) => fisher.name));
    for (const [name, run] of this.runs) {
      if (here.has(name)) continue;
      run.fish?.destroy();
      this.runs.delete(name);
    }
    if (fishers.length === 0 && !this.gfx) return;
    if (!this.gfx || !this.gfx.active) this.gfx = this.keep(this.scene.add.graphics().setDepth(DEPTH));
    const gfx = this.gfx;
    gfx.clear();
    for (const fisher of fishers) {
      const facing = fisher.facing === "left" ? "left" : "right";
      let run = this.runs.get(fisher.name);
      if (!run || run.facing !== facing) {
        run?.fish?.destroy();
        fisher.sprite.anims.stop();
        run = { angling: startAngling(now, this.random), facing, fish: null, pose: { beat: "throw", index: 0 }, landing: { x: fisher.x, y: fisher.y } };
        this.runs.set(fisher.name, run);
        this.begin(fisher, run, now);
      }
      this.step(fisher, run, now, gfx, reducedMotion);
    }
  }

  private begin(fisher: Fisher, run: Run, now: number): void {
    const dir = run.facing === "left" ? -1 : 1;
    run.landing = { x: fisher.x + dir * run.angling.reach, y: fisher.y - 2 };
    this.ring(run.landing.x, run.landing.y, now, 0.6);
  }

  private tip(fisher: Fisher, run: Run): { x: number; y: number } {
    // Every angler plays the same exported art as the farmer, so the rod ends where his does.
    const rod = rodTipOn(run.pose.beat, run.facing, run.pose.index);
    return { x: fisher.x + rod.x, y: fisher.y + rod.y };
  }

  private step(fisher: Fisher, run: Run, now: number, gfx: Phaser.GameObjects.Graphics, reducedMotion: boolean): void {
    const before = run.angling.phase;
    run.angling = advanceAngling(run.angling, now, this.random);
    const a = run.angling;
    if (a.phase !== before) {
      if (a.phase === "cast") {
        run.fish?.destroy();
        run.fish = null;
        this.begin(fisher, run, now);
      } else if (a.phase === "bite") {
        this.ring(run.landing.x, run.landing.y, now, 1);
      } else if (a.phase === "show") {
        this.showFish(fisher, run);
      } else if (a.phase === "lose") {
        this.ring(run.landing.x, run.landing.y, now, 0.8);
      } else if (a.phase === "rest") {
        run.fish?.destroy();
        run.fish = null;
      }
    }

    this.pose(fisher, run, now, reducedMotion);

    const tip = this.tip(fisher, run);
    const span = a.until - a.since;
    const t = Math.min(1, Math.max(0, (now - a.since) / Math.max(1, span)));
    const dir = run.facing === "left" ? -1 : 1;
    const bob = reducedMotion ? 0 : Math.sin(now / 520 + fisher.x) * 0.9;
    const home = { x: run.landing.x, y: run.landing.y + bob };

    if (a.phase === "cast") {
      // The float leaves the rod two beats in, and flies out in an arc.
      const release = 0.55;
      if (t < release) return;
      const flight = fishFlight(tip, run.landing, 12, 0.0012);
      const at = flight.at(((t - release) / (1 - release)) * flight.ms);
      this.line(gfx, tip, at, 1.4);
      this.float(gfx, at.x, at.y);
    } else if (a.phase === "wait") {
      this.line(gfx, tip, home, 1.1);
      this.float(gfx, home.x, home.y);
    } else if (a.phase === "bite") {
      // The float goes under and the line pulls tight, with a shiver.
      const shiver = reducedMotion ? 0 : Math.sin(now / 35) * 0.7;
      const dip = { x: run.landing.x + shiver, y: run.landing.y + 1.8 };
      this.line(gfx, tip, dip, 0.92);
      this.float(gfx, dip.x, dip.y);
    } else if (a.phase === "reel" || a.phase === "lose") {
      // The line comes back in: a hooked fish rides the float home, an empty line just returns.
      const k = t;
      const at = { x: run.landing.x + (tip.x - run.landing.x) * k, y: run.landing.y + (tip.y - run.landing.y) * k - Math.sin(k * Math.PI) * 5 };
      this.line(gfx, tip, at, 1.15 - k * 0.15);
      this.float(gfx, at.x, at.y);
    }
    if (a.phase === "show" && run.fish) {
      const lift = reducedMotion ? 0 : Math.sin(now / 160) * 0.8;
      run.fish.setPosition(fisher.x + dir * 2, fisher.y - HELD_ABOVE + lift).setDepth(fisher.y + 40);
    }
  }

  /** The sprite's frame for this beat, off the pack's own fishing rows (lib/stackacres-td/fishing-cast.ts). */
  private pose(fisher: Fisher, run: Run, now: number, reducedMotion: boolean): void {
    const a = run.angling;
    const age = now - a.since;
    const t = Math.min(1, Math.max(0, age / Math.max(1, a.until - a.since)));
    const through = (count: number): number => Math.min(count - 1, Math.floor(t * count));
    const loop = (count: number, ms: number): number => (reducedMotion ? 0 : Math.floor(Math.max(0, age) / ms) % count);
    switch (a.phase) {
      case "cast":
        run.pose = { beat: "throw", index: through(9) };
        break;
      case "wait":
        run.pose = { beat: "wait", index: loop(6, REST_FRAME_MS) };
        break;
      case "bite": {
        const [beat, index] = FIGHT[loop(FIGHT.length, TENSION_FRAME_MS)];
        run.pose = { beat, index };
        break;
      }
      case "reel":
      case "lose":
        run.pose = { beat: "caught", index: through(BRING_IN_FRAMES) };
        break;
      default:
        // Holding the fish up, or resting before the next cast: the line is in and the rod is at his side.
        run.pose = { beat: "caught", index: BRING_IN_FRAMES + loop(4, REST_FRAME_MS) };
    }
    const frame = fisher.sprite.anims.get(`${run.pose.beat}_${run.facing}`)?.frames[run.pose.index]?.textureFrame;
    if (frame !== undefined && fisher.sprite.frame.name !== String(frame)) fisher.sprite.setFrame(frame);
  }

  private showFish(fisher: Fisher, run: Run): void {
    run.fish?.destroy();
    run.fish = this.keep(
      this.scene.add.image(fisher.x, fisher.y - HELD_ABOVE, "fish", fishFrame(run.angling.species)).setFlipX(run.facing === "left"),
    );
  }

  /** A ring spreading on the water where the float lands or goes under. */
  private ring(x: number, y: number, _now: number, size: number): void {
    const ring = this.keep(this.scene.add.ellipse(x, y + 1, 6 * size, 3 * size).setStrokeStyle(1, 0xcdeefc).setDepth(DEPTH - 1));
    this.scene.tweens.add({
      targets: ring,
      scaleX: 3.5,
      scaleY: 3.5,
      alpha: 0,
      duration: 700,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  /** The line, sagging more the slacker it is (1 is a straight pull, more is loose). */
  private line(gfx: Phaser.GameObjects.Graphics, from: { x: number; y: number }, to: { x: number; y: number }, slack: number): void {
    gfx.lineStyle(1, LINE_RGB, 0.85);
    gfx.beginPath();
    gfx.moveTo(from.x, from.y);
    const sag = Math.max(from.y, to.y) + Math.max(0, slack - 0.9) * 14;
    const mx = (from.x + to.x) / 2;
    for (let i = 1; i <= 8; i++) {
      const u = i / 8;
      gfx.lineTo(
        (1 - u) * (1 - u) * from.x + 2 * (1 - u) * u * mx + u * u * to.x,
        (1 - u) * (1 - u) * from.y + 2 * (1 - u) * u * sag + u * u * to.y,
      );
    }
    gfx.strokePath();
  }

  private float(gfx: Phaser.GameObjects.Graphics, x: number, y: number): void {
    gfx.fillStyle(FLOAT_RGB, 1);
    gfx.fillCircle(x, y, 1.6);
    gfx.lineStyle(1, 0x140c1c, 1);
    gfx.strokeCircle(x, y, 1.6);
  }
}
