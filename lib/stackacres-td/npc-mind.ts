/**
 * What a person on the farm notices and does from moment to moment, on top of where their day has them.
 * npc-routine.ts says where someone should be at any hour.
 */

import { PERSON, gapBetween, stepRound } from "./elbow-room";
import type { Point } from "./movement";
import { chooseMotive, type Motive } from "./npc-intent";
import type { Dir, Pose } from "./npc-routine";

export interface Temperament {
  react: [number, number];
  attention: [number, number];
  fidget: [number, number];
  chatty: number;
  tempo: number;
}

type Anim = "walk" | "idle" | "sit" | "water" | "harvest" | "chop" | "fish";

export interface Other extends Point {
  name: string;
}

export interface Frame {
  now: number;
  dt: number;
  night: boolean;
  scheduled: (lagMs: number) => Pose;
  farmer: (Point & { walking: boolean }) | null;
  talking: boolean;
  others: Other[];
  /** Anything else on the ground to walk round, such as the dog. */
  underfoot?: readonly Point[];
  open: (p: Point) => boolean;
}

export interface Look extends Point {
  area: string;
  facing: Dir;
  anim: Anim;
  walkSpeed: number;
  animRate: number;
  says: "greet" | null;
  seat?: Point;
}

export const NOTICE_REACH = 72;
export const GREET_REACH = 40;
const GREET_COOLDOWN_MS = 90_000;
export const CATCH_UP = 1.8;
const HURRY_FROM_MS = 3000;
const BRISK = 1.15;
const RAMP_MS = 280;
const MEET_REACH = 64;
/** Far enough for two people talking to be seen as two, whichever way they stand. */
const MEET_APART = 22;
const MEET_PACE = 34;
const MEET_GIVE_UP_MS = 8000;
const MAX_LAG_MS = 45_000;
/** How far off their own path they'll go to get round somebody. */
const MAX_SIDESTEP = 30;
/** Quickest anyone steps aside, in px a second. */
const SIDESTEP_PACE = 46;
const CORNER_PACE = 110;
const LOOK_AHEAD = 40;
/** Sideways room to leave when passing someone, past just touching. */
const PASS_MARGIN = 2;
/** Someone in the way is waited for, but never for longer than this. */
const WAIT_AT_MOST_MS = 2500;
const THEN_PUSH_ON_MS = 1500;
/** Feet don't turn faster than this, so a squeeze between two people never spins anyone round. */
const TURN_AT_MOST_MS = 250;
/** After a step that only undoes the last one, what is drawn eases along instead of trembling. */
const SHAKY_FOR_MS = 500;
const SHAKY_EASE_MS = 90;
const YIELD_REACH = 22;
const YIELD_COOLDOWN_MS = 5000;

const VECTORS: Record<Dir, Point> = { down: { x: 0, y: 1 }, up: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export function facingToward(dx: number, dy: number, current: Dir): Dir {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if ((current === "left" && dx < 0) || (current === "right" && dx > 0)) {
    if (ax * 1.35 >= ay) return current;
  } else if ((current === "up" && dy < 0) || (current === "down" && dy > 0)) {
    if (ay * 1.35 >= ax) return current;
  }
  if (ax > ay) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

function everyone(f: Frame): Point[] {
  return [...(f.farmer ? [f.farmer] : []), ...f.others, ...(f.underfoot ?? [])];
}

/** The nearest place to step to, going by the offset from their own path. */
function clearSpot(from: Point, clear: (offset: Point) => boolean): Point | null {
  for (let reach = 4; reach <= MAX_SIDESTEP; reach += 4) {
    for (let turn = 0; turn < 16; turn++) {
      const angle = (turn * Math.PI) / 8;
      const spot = { x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach };
      if (Math.hypot(spot.x, spot.y) <= MAX_SIDESTEP && clear(spot)) return spot;
    }
  }
  return null;
}

export class Mind {
  private lag = 0;
  private rate = 1;
  private offset: Point = { x: 0, y: 0 };
  private prev: Pose | null = null;
  private facing: Dir = "down";
  private tracking = false;
  private pending: { dir: Dir; at: number } | null = null;

  private holdUntil = 0;
  private holdFace: Dir | null = null;
  private settleUntil = 0;
  private yieldedAt = Number.NEGATIVE_INFINITY;

  private noticeAt: number | null = null;
  private attentionUntil = 0;
  private closest = Infinity;
  private glanceUntil = 0;
  private nextGlanceAt = 0;
  private greetedAt = Number.NEGATIVE_INFINITY;

  private beat: { facing: Dir | null; anim: Anim | null; until: number } | null = null;
  private nextBeatAt = 0;
  private chat: { with: string; talkMs: number; until: number | null; giveUpAt: number; meet: Point | null } | null = null;
  private detour = false;
  /** Since when they have been stopped by someone in front, and until when they won't stop again. */
  private waitingFrom: number | null = null;
  private pushOnUntil = 0;
  private squeezed = false;
  private side = 0;
  /** Where they are shuffling to, off someone they ended up on top of. */
  private refuge: Point | null = null;
  /** The offset as drawn, which evens out steps that undo each other. */
  private drawn: Point = { x: 0, y: 0 };
  private shoved: Point = { x: 0, y: 0 };
  private shakyUntil = 0;
  private turnedAt = Number.NEGATIVE_INFINITY;
  private energy = 1;
  private socialNeed = 0;

  constructor(
    private readonly temper: Temperament,
    private readonly random: () => number,
  ) {}

  reset(): void {
    this.lag = 0;
    this.rate = 1;
    this.offset = { x: 0, y: 0 };
    this.prev = null;
    this.tracking = false;
    this.pending = null;
    this.holdUntil = 0;
    this.holdFace = null;
    this.settleUntil = 0;
    this.noticeAt = null;
    this.beat = null;
    this.chat = null;
    this.detour = false;
    this.waitingFrom = null;
    this.pushOnUntil = 0;
    this.squeezed = false;
    this.side = 0;
    this.refuge = null;
    this.drawn = { x: 0, y: 0 };
    this.shoved = { x: 0, y: 0 };
    this.shakyUntil = 0;
    this.turnedAt = Number.NEGATIVE_INFINITY;
    this.energy = 1;
    this.socialNeed = 0;
  }

  behind(): number {
    return this.lag;
  }

  free(now: number): boolean {
    return (
      this.prev !== null &&
      this.prev.doing !== "walk" &&
      this.prev.doing !== "fish" &&
      this.lag === 0 &&
      !this.detour &&
      this.chat === null &&
      now >= this.holdUntil &&
      now >= this.settleUntil &&
      (this.noticeAt === null || now >= this.attentionUntil)
    );
  }

  chatty(): number {
    return this.temper.chatty;
  }

  socialPull(): number {
    return this.temper.chatty * (0.35 + this.socialNeed * 0.65);
  }

  startChat(partner: string, talkMs: number, now: number, meet: Point | null = null): void {
    this.chat = { with: partner, talkMs, until: meet ? null : now + talkMs, giveUpAt: now + MEET_GIVE_UP_MS, meet };
    this.beat = null;
  }

  talking(): boolean {
    return this.chat !== null && this.chat.until !== null;
  }

  chatting(): boolean {
    return this.chat !== null || this.detour;
  }

  choreRest(): number {
    return 250 + this.random() * 650;
  }

  private between([low, high]: [number, number]): number {
    return low + this.random() * (high - low);
  }

  step(f: Frame): Look {
    const { now, dt } = f;
    const holding = f.talking || now < this.holdUntil || this.detour;

    const hurry = Math.max(BRISK, 1 + (CATCH_UP - 1) * Math.min(1, this.lag / HURRY_FROM_MS));
    const target = holding ? (this.lag >= MAX_LAG_MS ? 1 : 0) : this.lag > 0 ? hurry : 1;
    this.rate = approach(this.rate, target, dt / RAMP_MS);
    const before = this.lag;
    this.lag = Math.max(0, this.lag + dt * (1 - this.rate));
    if (this.lag === 0 && this.rate > 1) this.rate = 1;
    let pose = f.scheduled(this.lag);
    if (this.blocked(f, pose)) {
      // Somebody is in the way: their day waits a moment, exactly where it is.
      this.lag = before + dt;
      this.rate = 0;
      pose = f.scheduled(this.lag);
    }
    const work = pose.doing === "walk" || (pose.doing !== "idle" && pose.doing !== "sit" && pose.doing !== "fish");
    this.energy = Math.max(0, Math.min(1, this.energy + (work ? -dt / 480_000 : dt / 150_000)));
    this.socialNeed = Math.max(0, Math.min(1, this.socialNeed + (f.talking || this.chat ? -dt / 90_000 : dt / 240_000)));

    const prev = this.prev;
    if (!prev) this.nextBeatAt = now + this.between(this.temper.fidget);
    if (prev && prev.area === pose.area) {
      if (prev.doing !== "walk" && pose.doing === "walk" && !holding && this.lag < 1000) {
        this.rate = 0;
        this.holdUntil = now + this.between(this.temper.react);
        this.holdFace = pose.facing;
      } else if (prev.doing === "walk" && pose.doing !== "walk") {
        this.settleUntil = now + 300 + this.random() * 400;
        this.beat = null;
      }
    }
    if (prev && prev.area !== pose.area) {
      this.offset = { x: 0, y: 0 };
      this.chat = null;
      this.detour = false;
    }

    const moving = pose.doing === "walk" && pose.speed * this.rate > 1 && !this.detour;
    const heading = pose.doing === "walk" ? this.heading(f, pose) : VECTORS[pose.facing];
    const here = { x: pose.x + this.offset.x, y: pose.y + this.offset.y };

    const farmer = f.farmer;
    const toFarmer = farmer ? { x: farmer.x - here.x, y: farmer.y - here.y } : null;
    const farmerDist = toFarmer ? Math.hypot(toFarmer.x, toFarmer.y) : Infinity;
    if (farmerDist < NOTICE_REACH) {
      if (this.noticeAt === null) {
        this.noticeAt = now + this.between(this.temper.react);
        this.attentionUntil = this.noticeAt + this.between(this.temper.attention) * (f.night ? 0.5 : 1);
        this.nextGlanceAt = this.attentionUntil + this.between(this.temper.fidget);
        this.closest = farmerDist;
      } else if (farmerDist < this.closest - 16) {
        this.closest = farmerDist;
        this.attentionUntil = Math.max(this.attentionUntil, now + this.between(this.temper.attention) * 0.6);
      }
    } else if (farmerDist > NOTICE_REACH + 12) {
      this.noticeAt = null;
    }
    const aware = this.noticeAt !== null && now >= this.noticeAt;

    let says: Look["says"] = null;
    if (aware && farmerDist < GREET_REACH && !f.talking && now - this.greetedAt > GREET_COOLDOWN_MS) {
      this.greetedAt = now;
      says = "greet";
    }

    let watching = f.talking;
    if (!watching && aware && !moving) {
      if (now < this.attentionUntil) watching = true;
      else {
        if (now >= this.nextGlanceAt) {
          this.glanceUntil = now + 900 + this.random() * 700;
          this.nextGlanceAt = this.glanceUntil + this.between(this.temper.fidget);
        }
        watching = now < this.glanceUntil;
      }
    }

    if (moving && farmer && toFarmer && !farmer.walking && !holding && now - this.yieldedAt > YIELD_COOLDOWN_MS) {
      const ahead = toFarmer.x * heading.x + toFarmer.y * heading.y;
      if (farmerDist < YIELD_REACH && ahead > farmerDist * 0.6) {
        this.yieldedAt = now;
        this.holdUntil = now + 450 + this.random() * 400;
        this.holdFace = facingToward(toFarmer.x, toFarmer.y, pose.facing);
      }
    }

    const strolling = this.stroll(f, pose);
    const from = this.offset;
    if (!strolling && !this.detour && !f.talking) this.makeRoom(f, pose, here, heading, now < this.holdUntil);
    const aside = { x: this.offset.x - from.x, y: this.offset.y - from.y };
    const sidestepping = !moving && prev !== null && Math.hypot(aside.x, aside.y) > (SIDESTEP_PACE * dt) / 3000;

    const chat = this.chat;
    if (chat) {
      const partner = f.others.find((o) => o.name === chat.with);
      const arrived = chat.until === null && !strolling && (chat.meet === null || Math.hypot(pose.x + this.offset.x - chat.meet.x, pose.y + this.offset.y - chat.meet.y) < 1.5);
      if (arrived) chat.until = now + chat.talkMs;
      if (moving || f.talking || !partner || (chat.until === null ? now >= chat.giveUpAt : now >= chat.until)) this.chat = null;
    }

    const idleNow = !moving && !watching && !holding && !this.chat && now >= this.settleUntil;
    if (this.beat && (now >= this.beat.until || !idleNow)) this.beat = null;
    if (idleNow && !this.beat && now >= this.nextBeatAt) {
      this.beat = f.night ? null : this.quietBeat(f, pose, here, chooseMotive({
        needs: { energy: this.energy, social: this.socialNeed },
        doing: pose.doing,
        night: f.night,
        nearbyPeople: f.others.filter((other) => Math.hypot(other.x - here.x, other.y - here.y) < 110).length,
        farmerNearby: farmerDist < NOTICE_REACH,
        behindMs: this.lag,
      }));
      this.nextBeatAt = (this.beat?.until ?? now) + this.between(this.temper.fidget);
    }

    let facing: Dir;
    let anim: Anim;
    let tracking = false;
    if (strolling) {
      facing = strolling.dir;
      anim = "walk";
    } else if (moving) {
      facing = pose.facing;
      anim = "walk";
    } else if (sidestepping) {
      facing = facingToward(aside.x, aside.y, this.facing);
      anim = "walk";
    } else if (pose.doing === "fish" && !holding && !this.chat && now >= this.settleUntil) {
      facing = pose.facing;
      anim = "fish";
    } else if (watching && toFarmer) {
      facing = this.watch(toFarmer.x, toFarmer.y, now);
      anim = "idle";
      tracking = true;
    } else if (holding) {
      facing = this.holdFace ?? this.facing;
      anim = "idle";
    } else if (now < this.settleUntil) {
      facing = pose.doing === "walk" ? this.facing : pose.facing;
      anim = "idle";
    } else if (this.chat) {
      const partner = f.others.find((o) => o.name === this.chat!.with)!;
      facing = this.watch(partner.x - here.x, partner.y - here.y, now);
      anim = "idle";
      tracking = true;
    } else if (this.beat) {
      facing = this.beat.facing ?? pose.facing;
      anim = this.beat.anim ?? (pose.doing === "walk" ? "idle" : pose.doing);
    } else if (pose.doing === "walk") {
      facing = pose.facing;
      anim = "idle";
    } else {
      facing = pose.facing;
      anim = pose.doing;
    }
    if (prev && anim === "walk" && facing !== this.facing && now - this.turnedAt < TURN_AT_MOST_MS) facing = this.facing;
    if (facing !== this.facing) this.turnedAt = now;
    this.tracking = tracking;
    if (!tracking) this.pending = null;
    this.facing = facing;
    this.prev = pose;

    const shove = { x: this.offset.x - from.x, y: this.offset.y - from.y };
    if (shove.x * this.shoved.x + shove.y * this.shoved.y < -0.1) this.shakyUntil = now + SHAKY_FOR_MS;
    this.shoved = shove;
    const ease = prev && now < this.shakyUntil ? Math.min(1, dt / SHAKY_EASE_MS) : 1;
    this.drawn = { x: this.drawn.x + (this.offset.x - this.drawn.x) * ease, y: this.drawn.y + (this.offset.y - this.drawn.y) * ease };
    if (!f.open({ x: pose.x + this.drawn.x, y: pose.y + this.drawn.y })) this.drawn = this.offset;

    const tempo = this.temper.tempo * (f.night ? 0.75 : 1);
    return {
      area: pose.area,
      x: pose.x + this.drawn.x,
      y: pose.y + this.drawn.y,
      facing,
      anim,
      walkSpeed: strolling ? MEET_PACE : sidestepping ? SIDESTEP_PACE * 0.7 : anim === "walk" ? pose.speed * this.rate : 0,
      animRate: anim === "idle" ? tempo : tempo * Math.max(1, this.rate),
      says,
      ...(pose.seat ? { seat: pose.seat } : {}),
    };
  }

  private stroll(f: Frame, pose: Pose): { dir: Dir } | null {
    const meet = this.chat?.meet ?? null;
    if (!meet && !this.detour) return null;
    const dx = (meet ? meet.x - pose.x : 0) - this.offset.x;
    const dy = (meet ? meet.y - pose.y : 0) - this.offset.y;
    const gap = Math.hypot(dx, dy);
    if (gap < 0.5) {
      if (!meet) {
        this.offset = { x: 0, y: 0 };
        this.detour = false;
      }
      return null;
    }
    const step = Math.min(gap, (MEET_PACE * f.dt) / 1000);
    const next = { x: this.offset.x + (dx / gap) * step, y: this.offset.y + (dy / gap) * step };
    const from = { x: pose.x + this.offset.x, y: pose.y + this.offset.y };
    const straight = { x: pose.x + next.x, y: pose.y + next.y };
    const partner = f.others.find((o) => o.name === this.chat?.with);
    const bodies = f.now < this.pushOnUntil ? [] : everyone(f).filter((o) => o !== partner).map(({ x, y }) => ({ x, y, ...PERSON }));
    const round = stepRound(from, straight, bodies, f.open, this.side);
    if (!round || !f.open(round.at)) {
      // Going over, they give up on the chat; coming back, they stand where they have got to if that is near enough.
      if (meet) this.chat = null;
      if (Math.hypot(this.offset.x, this.offset.y) <= MAX_SIDESTEP) this.detour = false;
      else this.waitingFrom ??= f.now;
      return null;
    }
    this.side = round.side;
    next.x = round.at.x - pose.x;
    next.y = round.at.y - pose.y;
    this.detour = true;
    this.offset = next;
    return { dir: facingToward(dx, dy, this.facing) };
  }

  private heading(f: Frame, pose: Pose): Point {
    const ahead = f.scheduled(this.lag - 150);
    const dx = ahead.x - pose.x;
    const dy = ahead.y - pose.y;
    const length = Math.hypot(dx, dy);
    return length > 0.01 && ahead.area === pose.area ? { x: dx / length, y: dy / length } : VECTORS[pose.facing];
  }

  private watch(dx: number, dy: number, now: number): Dir {
    const want = facingToward(dx, dy, this.facing);
    if (!this.tracking) {
      this.pending = null;
      return want;
    }
    if (want === this.facing) {
      this.pending = null;
      return want;
    }
    if (!this.pending || this.pending.dir !== want) this.pending = { dir: want, at: now + this.between(this.temper.react) * 0.6 };
    return now >= this.pending.at ? want : this.facing;
  }

  private turnToNearest(f: Frame, pose: Pose, here: Point): { facing: Dir; anim: Anim; until: number } | null {
    const near = f.others
      .map((o) => ({ o, d: Math.hypot(o.x - here.x, o.y - here.y) }))
      .filter(({ d }) => d < 110)
      .sort((a, b) => a.d - b.d)[0];
    if (!near) return null;
    return { facing: facingToward(near.o.x - here.x, near.o.y - here.y, pose.facing), anim: "idle", until: f.now + 1200 + this.random() * 900 };
  }

  private quietBeat(f: Frame, pose: Pose, here: Point, motive: Motive): { facing: Dir | null; anim: Anim | null; until: number } | null {
    const roll = this.random();
    const now = f.now;
    if (motive === "work") return null;
    if (motive === "rest") return { facing: null, anim: "idle", until: now + 1600 + this.random() * 1200 };
    if (motive === "social") {
      const turned = this.turnToNearest(f, pose, here);
      if (turned) return turned;
    }
    if (pose.doing === "idle") {
      if (roll < 0.25) {
        const turned = this.turnToNearest(f, pose, here);
        if (turned) return turned;
      }
      if (roll < 0.7) {
        const turned = this.random();
        const side: Dir =
          VECTORS[pose.facing].x === 0 ? (turned < 0.5 ? "left" : "right") : turned < 0.6 ? "down" : pose.facing === "left" ? "right" : "left";
        return { facing: side, anim: "idle", until: now + 700 + this.random() * 900 };
      }
      return null;
    }
    if (pose.doing === "fish" || pose.doing === "sit") return null;
    return roll < 0.35 ? { facing: null, anim: "idle", until: now + 1200 + this.random() * 1000 } : null;
  }

  /**
   * Steps off their own path for people in the way, and back onto it once it is clear. Someone walking goes round
   * whoever is ahead; anyone standing where another person ends up shuffles over. Sitting and fishing they stay put.
   */
  private makeRoom(f: Frame, pose: Pose, here: Point, heading: Point, stopped: boolean): void {
    const people = everyone(f);
    const fixed = pose.doing === "sit" || pose.doing === "fish";
    const across = { x: -heading.y, y: heading.x };
    const clear = PERSON.rx * Math.abs(heading.y) + PERSON.ry * Math.abs(heading.x) + PASS_MARGIN;
    const at = (offset: Point): Point => ({ x: pose.x + offset.x, y: pose.y + offset.y });

    let want: Point | null = null;
    if (!fixed && pose.doing === "walk") {
      let nearest = LOOK_AHEAD;
      for (const person of people) {
        const dx = person.x - here.x;
        const dy = person.y - here.y;
        const ahead = dx * heading.x + dy * heading.y;
        const side = dx * across.x + dy * across.y;
        if (ahead <= 0 || ahead >= nearest || Math.abs(side) >= clear) continue;
        nearest = ahead;
        // The side with more room already, or whichever way they had begun to go.
        const first = Math.abs(side) > 2 || this.side === 0 ? (side > 0 ? -1 : 1) : this.side;
        for (const way of [first, -first]) {
          const shift = way * (clear + way * side);
          const offset = { x: this.offset.x + across.x * shift, y: this.offset.y + across.y * shift };
          if (Math.hypot(offset.x, offset.y) > MAX_SIDESTEP || !f.open(at(offset))) continue;
          if (people.some((other) => other !== person && gapBetween(at(offset), other) < 1)) continue;
          want = offset;
          this.side = way;
          break;
        }
      }
      if (nearest === LOOK_AHEAD) this.side = 0;
    }

    const crowded = !fixed && f.now >= this.pushOnUntil && people.some((person) => gapBetween(here, person) < 1);
    if (stopped && !crowded) return;
    if (!crowded) this.refuge = null;
    else {
      if (!this.refuge || people.some((person) => gapBetween(at(this.refuge!), person) < 1) || !f.open(at(this.refuge))) {
        this.refuge = clearSpot(this.offset, (offset) => f.open(at(offset)) && people.every((person) => gapBetween(at(offset), person) >= 1.05));
      }
      if (this.refuge) want = this.refuge;
    }

    const back = Math.max(0, 1 - f.dt / (this.squeezed ? 60 : 500));
    const home = { x: this.offset.x * back, y: this.offset.y * back };
    if (this.squeezed) want = null;
    if (Math.hypot(home.x, home.y) < 0.05) home.x = home.y = 0;
    let next = want ?? home;
    const dx = next.x - this.offset.x;
    const dy = next.y - this.offset.y;
    const far = Math.hypot(dx, dy);
    // Out of sight there is nobody to see them hurry: the first look at someone finds them already clear.
    const most = this.prev === null ? Infinity : (SIDESTEP_PACE * f.dt) / 1000;
    if (far > most) next = { x: this.offset.x + (dx * most) / far, y: this.offset.y + (dy * most) / far };
    if (!crowded && this.runsInto(f, here, at(next))) next = this.offset;
    const length = Math.hypot(next.x, next.y);
    if (length > MAX_SIDESTEP) next = { x: (next.x / length) * MAX_SIDESTEP, y: (next.y / length) * MAX_SIDESTEP };
    if (f.open(at(next))) this.offset = next;
    else if (!f.open(here)) {
      // Their path has taken them past a corner: straight back onto it, at a quick step and never in one jump.
      const off = Math.hypot(this.offset.x, this.offset.y);
      // No offset is nothing to walk back: dividing by it on a frame of no time made every later position NaN.
      const keep = this.prev === null || off === 0 ? 0 : Math.max(0, 1 - (CORNER_PACE * f.dt) / 1000 / off);
      this.offset = { x: this.offset.x * keep, y: this.offset.y * keep };
    }
  }

  /** Whether the next step of their day is into somebody. Never for long: a narrow place must not hold two people. */
  private blocked(f: Frame, next: Pose): boolean {
    const was = this.prev;
    if (!was || was.area !== next.area || this.detour || (next.x === was.x && next.y === was.y)) return this.stopWaiting();
    if (this.waitingFrom !== null && f.now - this.waitingFrom >= WAIT_AT_MOST_MS) {
      this.pushOnUntil = f.now + THEN_PUSH_ON_MS;
      return this.stopWaiting();
    }
    if (f.now < this.pushOnUntil) return false;
    const from = { x: was.x + this.offset.x, y: was.y + this.offset.y };
    const to = { x: next.x + this.offset.x, y: next.y + this.offset.y };
    // Round somebody and up against a wall: back onto their own path first, on foot rather than in one jump.
    this.squeezed = (this.offset.x !== 0 || this.offset.y !== 0) && !f.open(to);
    if (!this.squeezed && !this.runsInto(f, from, to)) return this.stopWaiting();
    this.waitingFrom ??= f.now;
    return true;
  }

  private stopWaiting(): false {
    this.waitingFrom = null;
    this.squeezed = false;
    return false;
  }

  private runsInto(f: Frame, from: Point, to: Point): boolean {
    const near = (person: Point) => gapBetween(to, person) < 1 && gapBetween(to, person) < gapBetween(from, person);
    return everyone(f).some(near);
  }
}

export function pickChat(
  people: { name: string; x: number; y: number; mind: Mind }[],
  now: number,
  lastTalked: Map<string, number>,
  random: () => number,
  open: (p: Point) => boolean = () => true,
): { a: string; b: string; meetA: Point; meetB: Point } | null {
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i];
      const b = people[j];
      if (!a.mind.free(now) || !b.mind.free(now)) continue;
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (gap > MEET_REACH * 2 + 16) continue;
      const key = [a.name, b.name].sort().join("|");
      if (now - (lastTalked.get(key) ?? Number.NEGATIVE_INFINITY) < 45_000) continue;
      if (random() > ((a.mind.socialPull() + b.mind.socialPull()) / 2) * 0.35) continue;
      const ux = gap > 0.5 ? (b.x - a.x) / gap : 1;
      const uy = gap > 0.5 ? (b.y - a.y) / gap : 0;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const half = MEET_APART / 2;
      const meetA = { x: mid.x - ux * half, y: mid.y - uy * half };
      const meetB = { x: mid.x + ux * half, y: mid.y + uy * half };
      const clear = (from: Point, to: Point) => [0.25, 0.5, 0.75, 1].every((t) => open({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }));
      if (!clear(a, meetA) || !clear(b, meetB)) continue;
      if (people.some((p) => p !== a && p !== b && (gapBetween(p, meetA) < 1 || gapBetween(p, meetB) < 1))) continue;
      lastTalked.set(key, now);
      return { a: a.name, b: b.name, meetA, meetB };
    }
  }
  return null;
}
