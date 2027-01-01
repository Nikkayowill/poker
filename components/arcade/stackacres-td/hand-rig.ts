import type Phaser from "phaser4";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import { CHARACTER_ORIGIN_Y } from "@/lib/stackacres-td/character-frame";
import { PERSON } from "@/lib/stackacres-td/elbow-room";
import { WalkRound } from "@/lib/stackacres-td/walk-round";
import { advance, findPath, lineClear, type Grid, type Point } from "@/lib/stackacres-td/movement";

export type HandJobKind = "water" | "harvest";

type Dir = "down" | "up" | "left" | "right";

const HAND_HOME: Point = { x: 716, y: 392 };
const SPEED = 46;
const WORK_MS = 1_100;
const MAX_QUEUE = 8;
const STAND_BELOW = 10;

export class HandRig {
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private shadow: Phaser.GameObjects.Ellipse | null = null;
  private hired = false;
  private at: Point = { ...HAND_HOME };
  private path: Point[] = [];
  private dir: Dir = "down";
  private jobs: { at: Point; kind: HandJobKind }[] = [];
  private working: { kind: HandJobKind; until: number } | null = null;
  private pending: HandJobKind | null = null;
  private goingHome = false;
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

  queue(jobs: { at: Point; kind: HandJobKind }[]): void {
    if (!this.hired) return;
    this.jobs = [...this.jobs, ...jobs.map((job) => ({ at: { x: job.at.x, y: job.at.y + STAND_BELOW }, kind: job.kind }))].slice(-MAX_QUEUE);
    this.goingHome = false;
  }

  update(time: number, delta: number, grid: Grid, farmer: Point, reducedMotion: boolean): void {
    if (!this.sprite || !this.hired) return;
    if (this.working) {
      if (time < this.working.until) return;
      this.working = null;
    }
    if (this.path.length === 0) {
      const next = this.jobs.shift();
      if (next) {
        if (reducedMotion) {
          this.place(next.at);
          this.work(time, next.kind);
          return;
        }
        this.path = findPath(grid, this.at, next.at);
        this.pending = next.kind;
        if (this.path.length === 0) {
          this.pending = null;
          return;
        }
      } else if (!this.goingHome && Math.hypot(this.at.x - HAND_HOME.x, this.at.y - HAND_HOME.y) > 2) {
        this.goingHome = true;
        this.path = reducedMotion ? [] : findPath(grid, this.at, HAND_HOME);
        if (this.path.length === 0) {
          this.place(HAND_HOME);
          this.play("idle_down");
        }
        return;
      } else {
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
    if (this.pending) {
      this.work(time, this.pending);
      this.pending = null;
    } else {
      this.goingHome = false;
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
    this.goingHome = false;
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
