import type Phaser from "phaser4";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import { CHARACTER_ORIGIN_Y } from "@/lib/stackacres-td/character-frame";
import { PERSON } from "@/lib/stackacres-td/elbow-room";
import { handBeds, HAND_HOME } from "@/lib/stackacres-td/hand-route";
import type { SoilTile } from "@/lib/stackacres/soil";
import { WalkRound } from "@/lib/stackacres-td/walk-round";
import { advance, findPath, lineClear, type Grid, type Point } from "@/lib/stackacres-td/movement";

export type HandJobKind = "water" | "harvest";

type Dir = "down" | "up" | "left" | "right";

type Job = { slot: number; kind: HandJobKind };
const SPEED = 46;
const WORK_MS = 1_100;
const MAX_QUEUE = 8;

export class HandRig {
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private shadow: Phaser.GameObjects.Ellipse | null = null;
  private hired = false;
  private at: Point = { ...HAND_HOME };
  private path: Point[] = [];
  private dir: Dir = "down";
  private jobs: Job[] = [];
  private grid: Grid | null = null;
  private soil: readonly SoilTile[] | null = null;
  private beds = new Map<number, Point>();
  private inspect = true;
  private working: { kind: HandJobKind; until: number } | null = null;
  private pending: Job | null = null;
  private round = new WalkRound();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  setHired(hired: boolean, area: string): void {
    if (hired === this.hired) return;
    this.hired = hired;
    if (!hired) this.reset();
    this.build(area);
  }

  build(area: string): void {
    if (this.sprite?.active) this.sprite.destroy();
    if (this.shadow?.active) this.shadow.destroy();
    this.sprite = null;
    this.shadow = null;
    if (!this.hired || area !== "homestead" || !this.scene.textures.exists("earl")) return;
    const sprite = this.keep(this.scene.add.sprite(this.at.x, this.at.y, "earl").setOrigin(0.5, CHARACTER_ORIGIN_Y).setDepth(this.at.y));
    this.scene.anims.createFromAseprite("earl", undefined, sprite);
    this.sprite = sprite;
    this.shadow = this.keep(this.scene.add.ellipse(this.at.x + 1, this.at.y + 1, 13, 4, 0x140c1c, 0.28).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS));
    this.play(this.working ? `${this.working.kind}_${this.dir}` : this.path.length > 0 ? `walk_${this.dir}` : `idle_${this.dir}`);
  }

  queue(jobs: Job[]): void {
    if (!this.hired || !jobs.length) return;
    this.jobs = [...this.jobs, ...jobs].slice(-MAX_QUEUE);
    // A real chore interrupts the initial walk to look over the beds.
    if (!this.pending) this.path = [];
  }

  get label(): string {
    if (this.busy || this.path.length) return "Earl, hired hand";
    return this.beds.size ? "Earl · Waiting for dry or ripe crops" : "Earl · No reachable beds here";
  }

  private refresh(grid: Grid, soil: readonly SoilTile[]): void {
    if (this.grid === grid && this.soil === soil) return;
    const previous = this.grid;
    const previousSoil = this.soil;
    this.grid = grid;
    this.soil = soil;
    // Poll responses can replace both objects without moving a single tile.
    if (previous && previousSoil && previousSoil.length === soil.length &&
      soil.every(({ order, tx, ty }, i) => previousSoil[i].order === order && previousSoil[i].tx === tx && previousSoil[i].ty === ty) &&
      previous.blocked.size === grid.blocked.size && [...grid.blocked].every(key => previous.blocked.has(key))) return;

    const { spots, contains } = handBeds(grid, soil);
    this.beds = spots;
    this.inspect = true;
    if (this.pending) this.jobs.unshift(this.pending);
    this.pending = null;
    this.path = [];
    this.working = null;
    this.round.reset();
    // Building over him or sealing him inside a pen must not strand him there.
    if (!contains(this.at)) this.place(HAND_HOME);
    this.play("idle_down");
  }

  update(time: number, delta: number, grid: Grid, farmer: Point, reducedMotion: boolean, soil: readonly SoilTile[]): void {
    if (!this.sprite || !this.hired) return;
    this.refresh(grid, soil);
    if (this.working) {
      if (time < this.working.until) return;
      this.working = null;
      this.play("idle_down");
    }
    if (!this.path.length) {
      if (!this.jobs.length && !this.inspect) return;
      // A slot survives harvest and replant. Resolve it only when setting off.
      const near = (p: Point) => Math.hypot(this.at.x - p.x, this.at.y - p.y);
      this.jobs = this.jobs.filter(job => this.beds.has(job.slot));
      this.jobs.sort((a, b) => near(this.beds.get(a.slot)!) - near(this.beds.get(b.slot)!));
      this.pending = this.jobs.shift() ?? null;
      let goal = this.pending ? this.beds.get(this.pending.slot) : undefined;
      if (!goal && this.inspect) {
        for (const bed of this.beds.values()) if (!goal || near(bed) < near(goal)) goal = bed;
      }
      this.inspect = false;
      if (!goal) {
        this.play("idle_down");
        return;
      }
      this.path = findPath(grid, this.at, goal);
      if (reducedMotion) {
        this.place(goal);
        this.path = [];
        if (this.pending) this.work(time, this.pending.kind);
        this.pending = null;
        return;
      }
    }

    const step = advance(this.at, this.path, (SPEED * Math.min(delta, 100)) / 1000);
    const goal = this.path[this.path.length - 1];
    const inWay = [{ ...farmer, ...PERSON }];
    const at = this.round.step(this.at, step.at, inWay, (p) => lineClear(grid, p, p), delta);
    this.face(at.x - this.at.x, at.y - this.at.y);
    this.place(at);
    this.path = step.path;
    if (at !== step.at) {
      this.path = this.round.onward(at, step.path.length > 0 ? step.path : [goal], inWay, false);
      if (this.path.length > 0 && !lineClear(grid, at, this.path[0])) this.path = findPath(grid, at, goal);
    }
    if (this.path.length > 0) {
      this.play(`walk_${this.dir}`);
      return;
    }
    if (this.pending && Math.hypot(at.x - goal.x, at.y - goal.y) <= grid.tile) {
      this.work(time, this.pending.kind);
      this.pending = null;
    } else {
      this.pending = null;
      this.dir = "down";
      this.play("idle_down");
    }
  }

  get drawn(): boolean {
    return this.sprite !== null;
  }

  get position(): Point {
    return { ...this.at };
  }

  get busy(): boolean {
    return this.working !== null || this.pending !== null || this.jobs.length > 0;
  }

  private work(time: number, kind: HandJobKind): void {
    this.dir = "up";
    this.working = { kind, until: time + WORK_MS };
    this.play(`${kind}_${this.dir}`);
  }

  private reset(): void {
    this.at = { ...HAND_HOME };
    this.path = [];
    this.jobs = [];
    this.working = null;
    this.pending = null;
    this.grid = null;
    this.soil = null;
    this.beds.clear();
    this.inspect = true;
    this.dir = "down";
  }

  private place(at: Point): void {
    this.at = { ...at };
    if (this.sprite) sortAt(this.sprite.setPosition(at.x, at.y), at.y);
    this.shadow?.setPosition(at.x + 1, at.y + 1);
  }

  private face(dx: number, dy: number): void {
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
    this.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
  }

  private play(key: string): void {
    if (!this.sprite || this.sprite.anims.currentAnim?.key === key) return;
    this.sprite.play({ key, repeat: -1 });
  }
}
