import * as Phaser from "phaser";
import { aimToward, leadPoint, newTrigger, readTrigger, targetUnder, updateLock, type Lock, type Target } from "@/lib/stackdead/aim";
import { lineOfSight } from "@/lib/stackdead/geometry";
import { currentWeapon, enemyDef, isDormant, STEP_SECONDS } from "@/lib/stackdead/sim";
import { stickMove } from "@/lib/stackdead/stick";
import type { PlayerInput } from "@/lib/stackdead/types";
import { type Point, type ButtonName, BUTTON_NAMES, type SceneShared, STICK_RADIUS } from "./shared";

/** CSS pixels. */
const PAD_GRAB = 1.5;
const AIM_MIN_REACH = 30;
const LOCK_SLACK = 20;
const LOCK_BREAK = 28;
const BUTTON_RADIUS = 30;
/** How fast a zombie's remembered velocity follows what it is doing now (0 to 1 a step). */
const VELOCITY_BLEND = 0.25;

export interface Pad {
  id: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
}

interface FireTouch {
  id: number;
  x: number;
  y: number;
  lock: Lock | null;
}

/** Keyboard, mouse and touch turned into the `PlayerInput` the sim reads, plus where the player is aiming. */
export class Controls {
  moveStick: Pad | null = null;
  fireTouch: FireTouch | null = null;
  usePointer: number | null = null;
  trigger = newTrigger();
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private reloadQueued = false;
  private meleeQueued = false;
  private grenadeQueued = false;
  private selectQueued: number | null = null;
  /** Set by a tap that was over before the next step ran. */
  private useQueued = false;
  private fireTapped = false;
  private aimAngle = 0;
  private motion = new Map<number, { x: number; y: number; vx: number; vy: number }>();

  constructor(private readonly scene: SceneShared) {}

  setup(): void {
    this.scene.input.addPointer(2);
    this.scene.input.mouse?.disableContextMenu();

    const keyboard = this.scene.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,F") as Record<string, Phaser.Input.Keyboard.Key>;
      keyboard.on("keydown-R", () => {
        if (this.scene.sim.status !== "playing") this.scene.restart();
        else this.reloadQueued = true;
      });
      keyboard.on("keydown-P", () => this.scene.togglePause());
      keyboard.on("keydown-ESC", () => this.scene.togglePause());
      keyboard.on("keydown-V", () => (this.meleeQueued = true));
      keyboard.on("keydown-G", () => (this.grenadeQueued = true));
      keyboard.on("keydown-ONE", () => (this.selectQueued = 0));
      keyboard.on("keydown-TWO", () => (this.selectQueued = 1));
      keyboard.on("keydown-THREE", () => (this.selectQueued = 2));
    }

    this.scene.input.on("wheel", (_pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      this.cycleWeapon(dy > 0 ? 1 : -1);
    });

    this.scene.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.scene.handleMenuTap(pointer)) return;
      if (!pointer.wasTouch) return;
      this.scene.touch = true;

      const button = this.buttonAt(pointer.x, pointer.y);
      if (button) {
        this.pressButton(button, pointer.id);
        return;
      }

      const { moveHome, u } = this.scene.layoutNow;
      if (Math.hypot(pointer.x - moveHome.x, pointer.y - moveHome.y) <= STICK_RADIUS * PAD_GRAB * u) {
        if (this.moveStick) return;
        this.moveStick = { id: pointer.id, originX: moveHome.x, originY: moveHome.y, x: pointer.x, y: pointer.y };
        return;
      }

      if (!this.fireTouch) {
        this.fireTouch = { id: pointer.id, x: pointer.x, y: pointer.y, lock: null };
        // Aimed now, not on the next step: a quick tap can be over before one runs.
        this.aimFromTouch(this.fireTouch);
        this.fireTapped = true;
      }
    });

    this.scene.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (this.moveStick?.id === pointer.id) {
        this.moveStick.x = pointer.x;
        this.moveStick.y = pointer.y;
      }
      if (this.fireTouch?.id === pointer.id) {
        this.fireTouch.x = pointer.x;
        this.fireTouch.y = pointer.y;
      }
    });

    const release = (pointer: Phaser.Input.Pointer): void => {
      if (this.usePointer === pointer.id) this.usePointer = null;
      if (this.moveStick?.id === pointer.id) this.moveStick = null;
      if (this.fireTouch?.id === pointer.id) this.fireTouch = null;
    };
    this.scene.input.on("pointerup", release);
    this.scene.input.on("pointerupoutside", release);
  }

  /** Reading the one-press buttons uses them up. */
  takeInput(): PlayerInput {
    const input = this.readInput();
    this.reloadQueued = false;
    this.meleeQueued = false;
    this.grenadeQueued = false;
    this.useQueued = false;
    this.selectQueued = null;
    return input;
  }

  /** The input as it stands now, without using up the one-press buttons. */
  readInput(): PlayerInput {
    const key = (name: string): number => (this.keys?.[name]?.isDown ? 1 : 0);
    let move = { x: key("D") + key("RIGHT") - key("A") - key("LEFT"), y: key("S") + key("DOWN") - key("W") - key("UP") };
    if (this.moveStick) move = stickMove(this.padVector(this.moveStick));

    const player = this.scene.me;
    let held = this.fireTapped;
    this.fireTapped = false;

    if (this.fireTouch) {
      this.aimFromTouch(this.fireTouch);
      held = true;
    } else if (!this.scene.touch) {
      const pointer = this.scene.input.mousePointer;
      const world = this.scene.screenToWorld(pointer.x, pointer.y);
      this.aimAngle = Math.atan2(world.y - player.pos.y, world.x - player.pos.x);
      held = held || pointer.leftButtonDown();
    }

    const fire = readTrigger(this.trigger, held, currentWeapon(this.scene.me).automatic, STEP_SECONDS);
    return {
      move,
      aim: this.aimAngle,
      fire,
      reload: this.reloadQueued,
      interact: key("E") + key("F") > 0 || this.usePointer !== null || this.useQueued,
      selectWeapon: this.selectQueued,
      melee: this.meleeQueued,
      grenade: this.grenadeQueued,
    };
  }

  private pressButton(name: ButtonName, pointerId: number): void {
    if (name === "reload") this.reloadQueued = true;
    else if (name === "swap") this.cycleWeapon(1);
    else if (name === "melee") this.meleeQueued = true;
    else if (name === "grenade") this.grenadeQueued = true;
    else {
      this.usePointer = pointerId;
      this.useQueued = true;
    }
  }

  padVector(pad: Pad | null): Point {
    if (!pad) return { x: 0, y: 0 };
    const radius = STICK_RADIUS * this.scene.layoutNow.u;
    const dx = (pad.x - pad.originX) / radius;
    const dy = (pad.y - pad.originY) / radius;
    const length = Math.hypot(dx, dy);
    return length > 1 ? { x: dx / length, y: dy / length } : { x: dx, y: dy };
  }

  private aimFromTouch(touch: FireTouch): void {
    const { walls } = this.scene.sim;
    const player = this.scene.me;
    const { u } = this.scene.layoutNow;
    const thumb = { ...touch };
    const targets = this.targets();
    const over = targetUnder(this.scene.screenToWorld(touch.x, touch.y), targets, (LOCK_SLACK * u) / this.scene.zoom, player.pos, walls);
    touch.lock = updateLock(touch.lock, thumb, over, targets, (target) => lineOfSight(player.pos, target.pos, walls), LOCK_BREAK * u);
    const locked = touch.lock ? targets.find((target) => target.id === touch.lock?.id) : undefined;
    if (locked) {
      const at = leadPoint(player.pos, locked, currentWeapon(this.scene.me).projectileSpeed);
      this.aimAngle = Math.atan2(at.y - player.pos.y, at.x - player.pos.x);
      return;
    }
    const me = this.scene.worldToScreen(player.pos.x, player.pos.y);
    this.aimAngle = aimToward(me, thumb, AIM_MIN_REACH * u, this.aimAngle);
  }

  private targets(): Target[] {
    return this.scene.sim.enemies.filter((enemy) => !isDormant(enemy)).map((enemy) => {
      const seen = this.motion.get(enemy.id);
      return { id: enemy.id, pos: enemy.pos, radius: enemyDef(enemy.defId).radius, vel: { x: seen?.vx ?? 0, y: seen?.vy ?? 0 } };
    });
  }

  trackMotion(dt: number): void {
    const live = new Set<number>();
    for (const enemy of this.scene.sim.enemies) {
      live.add(enemy.id);
      const before = this.motion.get(enemy.id);
      if (!before) {
        this.motion.set(enemy.id, { x: enemy.pos.x, y: enemy.pos.y, vx: 0, vy: 0 });
        continue;
      }
      const vx = (enemy.pos.x - before.x) / dt;
      const vy = (enemy.pos.y - before.y) / dt;
      before.vx += (vx - before.vx) * VELOCITY_BLEND;
      before.vy += (vy - before.vy) * VELOCITY_BLEND;
      before.x = enemy.pos.x;
      before.y = enemy.pos.y;
    }
    for (const id of this.motion.keys()) if (!live.has(id)) this.motion.delete(id);
  }

  private cycleWeapon(direction: number): void {
    const count = this.scene.me.weaponIds.length;
    this.selectQueued = (this.scene.me.weaponIndex + direction + count) % count;
  }

  private buttonAt(x: number, y: number): ButtonName | null {
    const { buttons, u } = this.scene.layoutNow;
    const reach = (BUTTON_RADIUS + 6) * u;
    let best: ButtonName | null = null;
    let bestDistance = Infinity;
    for (const name of BUTTON_NAMES) {
      if (name === "use" && !this.scene.nearby) continue;
      if (name === "swap" && this.scene.me.weaponIds.length < 2) continue;
      if (name === "grenade" && this.scene.me.grenades <= 0) continue;
      const dist = Math.hypot(x - buttons[name].x, y - buttons[name].y);
      if (dist <= reach && dist < bestDistance) {
        best = name;
        bestDistance = dist;
      }
    }
    return best;
  }

  /** Lets go of the sticks, for a pause. */
  releaseSticks(): void {
    this.moveStick = null;
    this.fireTouch = null;
  }

  /** Forgets everything held or queued, for a new run. */
  reset(): void {
    this.aimAngle = 0;
    this.fireTouch = null;
    this.fireTapped = false;
    this.trigger = newTrigger();
    this.motion.clear();
    this.usePointer = null;
    this.useQueued = false;
    this.meleeQueued = false;
    this.grenadeQueued = false;
  }
}
