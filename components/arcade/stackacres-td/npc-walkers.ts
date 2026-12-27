import Phaser from "phaser";
import { INSTITUTION_IDS } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, type RevivalStages } from "@/lib/stackacres/revival";
import { preparePaths, type Grid, type Point } from "@/lib/stackacres-td/movement";
import { inView, type CityView } from "./city-view";
import type { Fisher } from "./angler-rig";
import { Mind, NOTICE_REACH, GREET_REACH, pickChat, facingToward, type Other } from "@/lib/stackacres-td/npc-mind";
import { composeChat, talkers, type Chat, type Topic } from "@/lib/stackacres-td/npc-talk";
import { TownTalk, type Ask, type Moment, type Nearby } from "@/lib/stackacres-td/town-talk";
import {
  areaMapOf,
  daySeed,
  planDay,
  poseOn,
  stationNameOn,
  type AreaMap,
  type AreaSpecForRoutines,
  type DayPlan,
  type Dir,
  type Pose,
} from "@/lib/stackacres-td/npc-routine";
import { NPC_ROUTINES, NPC_TEMPERAMENTS, scheduleFor, type FarmSchedule } from "@/lib/stackacres-td/npc-schedules";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { mulberry32 } from "@/lib/seeded-random";

/** The NPC sheets' four-frame walk was timed for this pace. */
const WALK_TIMED_FOR = 40;
/** How often two people who happen to be near each other think about stopping for a word. */
const CHAT_CHECK_MS = 1000;
const GREET_COOLDOWN_MS = 90_000;
/** Two people walking this close to each other (map px) may say good morning in passing. */
const PASSING_REACH = 40;
/** The same two don't greet in passing again for this long. */
const PASSING_COOLDOWN_MS = 70_000;
/** Someone this close to a chat can be talked about, and the farmer this close overhears it. */
const NEARBY_REACH = 150;
const OVERHEAR_REACH = 120;
/** Talking holds someone only while the farmer stays with them. */
const TALK_REACH = 48;

/** Where a seat is from the square they walk to, unless the spot says: straight up onto it. A sitter eases
 *  across this many px a frame. */
const DEFAULT_SEAT = { x: 0, y: -16 };
const SEAT_STEP = 2;

export interface WalkerNode {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
}

export interface FarmerView extends Point {
  walking: boolean;
}

export type Says = "greet";

/** A chat under way: who, what they will say, and when the talk began (once both have walked up). */
interface Conversation {
  a: string;
  b: string;
  chat: Chat;
  startedAt: number | null;
  said: number;
}

/** A day's plan is a few ms of path finding (more on a phone), so a frame spends no more than this on
 *  rebuilding old ones, and a rebuild that has not begun by then waits for the next frame. */
const PLAN_MS_PER_FRAME = 3;
/** From this hour the next day's plans are made ahead, so midnight doesn't plan everyone at once. */
const PLAN_AHEAD_FROM_HOUR = 20;

/** How long after the last word a bubble stays up. */
const BUBBLE_LINGER_MS = 1200;

function sameBlocked(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const key of a) if (!b.has(key)) return false;
  return true;
}

/** Whether someone keeps a routine, and so is placed by the clock rather than by area.json. */
export function keepsRoutine(name: string): boolean {
  return Object.hasOwn(NPC_ROUTINES, name);
}

/**
 * The people on the farm going about their day (lib/stackacres-td/npc-schedules.ts), each with a mind of
 * their own on top of it (lib/stackacres-td/npc-mind.ts). Every frame each one is put where their day
 * has them, walking, fishing, watering or picking, as their mind plays it: noticing the farmer, looking
 * about, stepping out of the way, stopping for a word. Someone whose day has taken them to another area
 * (Ray at his barn counter, or home in town) is hidden here and seen there.
 *
 * Each day is that day's own variation on the routine, seeded by the farm's day number, so it is the
 * same on every device and different from yesterday.
 */
export class NpcWalkers {
  /** A plan and the state of the ground it was walked over, so a changed fence re-plans it a few at a time. */
  private plans = new Map<string, { plan: DayPlan; ground: number }>();
  /** Each area's picture of what blocks it is built once: the map itself never changes. */
  private baseMaps = new WeakMap<AreaSpecForRoutines, AreaMap>();
  /** The last live grid of every area the farmer has been in, kept for when he is somewhere else. */
  private grids = new Map<string, Grid>();
  /** Counts the times any area's blocked tiles really changed. */
  private ground = 0;
  private cityPaths?: ReturnType<typeof preparePaths>;
  /** Ms spent this frame on plans: a change to the ground must not re-plan everyone in one go. */
  private planned = 0;
  private minds = new Map<string, Mind>();
  private keys = new Map<string, string>();
  private hooked = new WeakSet<Phaser.GameObjects.Sprite>();
  private lifts = new WeakMap<WalkerNode, Point>();
  private live: { area: string; grid: Grid } | null = null;
  /** Everyone's day on this farm: Ray and Ivy tend the Greenhouse only once one stands. */
  private schedule: FarmSchedule = scheduleFor(null);
  /** People someone else is moving for now (the opening's choreography): left where they stand. */
  private held = new Set<string>();
  private msPerHour = 3_600_000;
  private varied = true;
  /** Real ms per hour of the clock their day is read from: the farm's own, or a pinned dev clock's. */
  private clockMsPerHour: number | null = null;
  private stale = true;
  private lastTalked = new Map<string, number>();
  private lastTopic = new Map<string, Topic>();
  private conversations: Conversation[] = [];
  private nextChatCheck = 0;
  private talk: { name: string; at: Point; until: number } | null = null;
  private greetedAt = new Map<string, number>();
  /** The current farm day, used to keep all NPC improvisation reproducible. */
  private mindDay: number | null = null;
  private socialRandom = mulberry32(0);
  /** What the townsfolk say when they have no written lines: made up from the moment (town-talk.ts). */
  private townTalk = new TownTalk(() => this.socialRandom());
  private passedAt = new Map<string, number>();
  /** Greetings in passing: lines waiting their turn, none of which hold anyone still. */
  private passing: { lines: { who: string; partner: string; text: string; at: number }[]; started: number; said: number }[] = [];
  private lastDay = 0;
  private lastHour = 12;
  /** Who was fishing on the map on the last frame, and which way they face: the scene hangs a line on each. */
  private fishing: Fisher[] = [];
  /** Who was on the map and where on the last frame, for who is about when someone is asked for news. */
  private lastShown: { name: string; x: number; y: number; doing: string }[] = [];

  private setDay(day: number): void {
    if (this.mindDay === day) return;
    this.mindDay = day;
    this.minds.clear();
    this.socialRandom = mulberry32(daySeed("npc-social", day));
    this.townTalk.setDay(day);
  }

  /** The kind of place someone is keeping at `hour` on `day`, by the end of their station's name ("stalls"), or undefined. */
  private placeOf(name: string, day: number, hour: number): string | undefined {
    if (!this.schedule.routines[name]) return undefined;
    const kept = stationNameOn((d) => this.plan(name, d), day * 24 + hour);
    // "mabel-stalls-2" is the second spot at the stalls.
    const tail = kept.split("-").slice(1).join("-").replace(/-\d+$/, "");
    return tail || undefined;
  }

  /** Something to say as the farmer comes near a townsperson, or null: their trade, or a greeting for the hour. */
  farmerLine(name: string): string | null {
    if (talkers().includes(name)) return null;
    return this.townTalk.toFarmer(name, this.momentFor(name, [], true));
  }

  /** What someone answers when the farmer stops them and picks a choice (town-talk.ts), or null at night. */
  answerFarmer(name: string, ask: Ask): { text: string; done: boolean } | null {
    const me = this.lastShown.find((p) => p.name === name);
    const nearby: Nearby[] = me
      ? this.lastShown
          .filter((p) => p.name !== name && Math.hypot(p.x - me.x, p.y - me.y) < NEARBY_REACH)
          .map((p) => ({ name: p.name, doing: p.doing, place: this.placeOf(p.name, this.lastDay, this.lastHour) }))
      : [];
    return this.townTalk.answer(name, ask, this.momentFor(name, nearby, true));
  }

  private momentFor(name: string, nearby: Nearby[], farmerNear: boolean, partner?: string): Moment {
    return {
      hour: this.lastHour,
      day: this.lastDay,
      place: this.placeOf(name, this.lastDay, this.lastHour),
      nearby,
      farmerNear,
      metToday: partner ? this.townTalk.metTimes(name, partner) : 0,
      shelvesBare: this.shelvesBare,
      rainy: this.rainyDays.has(this.lastDay),
    };
  }

  /** The last supply bus left short, so the town grumbles about it. */
  shelvesBare = false;

  constructor(
    private readonly specs: Map<string, AreaSpecForRoutines>,
    private readonly standing: Record<Dir, string>,
  ) {}

  /** The people fishing on this map right now. */
  anglers(): readonly Fisher[] {
    return this.fishing;
  }

  names(): string[] {
    return Object.keys(NPC_ROUTINES);
  }

  /** The walk grid of the area the farmer is in, with his fences and whatever stands today. */
  setLiveGrid(area: string, grid: Grid): void {
    this.live = { area, grid };
    const before = this.grids.get(area);
    this.grids.set(area, grid);
    // Walking back into a place with nothing changed is not a reason to plan everyone's day again.
    if (before && sameBlocked(before.blocked, grid.blocked)) return;
    if (area === "city") this.cityPaths = preparePaths(grid);
    this.ground += 1;
  }

  /** The farm's Greenhouse went up (or came down): Ray and Ivy's days are planned again around it. */
  setGreenhouse(site: GreenhouseSite | null): void {
    const next = scheduleFor(site);
    if (next === this.schedule) return;
    this.schedule = next;
    this.stale = true;
  }

  /** The farm days (routine day numbers) that are rainy, as the server rolled them. Plans for those days use
   *  each routine's rain variant. */
  setRainyDays(days: readonly number[]): void {
    const next = new Set(days);
    if (next.size === this.rainyDays.size && [...next].every((day) => this.rainyDays.has(day))) return;
    this.rainyDays = next;
    this.stale = true;
  }

  private rainyDays = new Set<number>();

  /** How far each Town Revival institution has come (lib/stackacres/revival.ts): routines with a `revived` day
   *  keep it once theirs is far enough along. */
  setRevival(stages: RevivalStages): void {
    if (INSTITUTION_IDS.every((id) => stages[id] === this.revival[id])) return;
    this.revival = stages;
    this.stale = true;
  }

  private revival: RevivalStages = FRESH_REVIVAL;

  /** How long a game hour lasts in real ms. */
  setHourLength(ms: number): void {
    if (ms === this.msPerHour) return;
    this.msPerHour = ms;
    this.stale = true;
  }

  /** A pinned dev clock, ticking at `realMsPerHour`, or null for the farm clock. Pinned, every day is the
   *  routine to the letter, so a preview or an e2e spec finds everyone where the schedule says, and a
   *  pause is measured on the pinned clock so it never rewinds anyone along their walk. */
  setPinnedClock(realMsPerHour: number | null): void {
    this.clockMsPerHour = realMsPerHour;
    if (this.varied === (realMsPerHour === null)) return;
    this.varied = realMsPerHour === null;
    this.stale = true;
  }

  /** Leaves someone exactly where the caller puts them until `release`. */
  hold(name: string): void {
    this.held.add(name);
  }

  /** Gives someone back to their day: they are placed by the clock again from the next frame. */
  release(name: string): void {
    if (!this.held.delete(name)) return;
    this.minds.get(name)?.reset();
    this.keys.delete(name);
  }

  /** Where someone's day has them at an hour, for handing them back without a jump. */
  scheduledAt(name: string, day: number, hour: number): { area: string; x: number; y: number } | null {
    const pose = this.pose(name, day, hour, true);
    return pose ? { area: pose.area, x: pose.x, y: pose.y } : null;
  }

  /** On entering an area: everyone is placed afresh, not walked in from where they stood on the last map. */
  clear(): void {
    for (const mind of this.minds.values()) mind.reset();
    this.keys.clear();
    this.conversations = [];
    this.talk = null;
    this.nextChatCheck = 0;
  }

  /** The farmer has started talking to someone (or has tapped them and is walking over): they stop for
   *  him while he stays with them, up to a limit, then hurry to catch up with their day. */
  talkTo(name: string, farmer: Point, now: number): void {
    if (keepsRoutine(name)) this.talk = { name, at: { ...farmer }, until: now + 45_000 };
  }

  /** Where someone is and what they are doing on `day` at `hour`, or null when they keep no routine. */
  pose(name: string, day: number, hour: number, reducedMotion: boolean): Pose | null {
    if (!keepsRoutine(name)) return null;
    return this.scheduled(name, day * 24 + hour, reducedMotion);
  }

  /** Their day at an absolute game time (game hours since day 0). */
  private scheduled(name: string, gameHours: number, reducedMotion: boolean): Pose {
    return poseOn((day) => this.plan(name, day), gameHours, reducedMotion);
  }

  private plan(name: string, day: number): DayPlan {
    if (this.stale) {
      this.stale = false;
      this.plans.clear();
    }
    const key = `${name}:${day}`;
    const kept = this.plans.get(key);
    // A plan made over older ground is still a good guess: it is served until its turn to be rebuilt comes.
    if (kept && (kept.ground === this.ground || this.planned >= PLAN_MS_PER_FRAME)) return kept.plan;
    const began = performance.now();
    const areas: Record<string, AreaMap> = {};
    for (const [area, spec] of this.specs) {
      let base = this.baseMaps.get(spec);
      if (!base) {
        base = areaMapOf(spec);
        this.baseMaps.set(spec, base);
      }
      areas[area] = base;
    }
    for (const [area, grid] of this.grids) if (areas[area]) areas[area] = { ...areas[area], grid };
    if (this.live?.area === "city") areas.city = { ...areas.city, route: this.cityPaths };
    // A pinned clock keeps the routine to the letter, rain or not (see setPinnedClock).
    const plan = planDay(this.schedule.routines[name], this.schedule.stations, areas, this.msPerHour, this.varied ? daySeed(name, day) : undefined, this.varied ? day : undefined, this.varied && this.rainyDays.has(day), this.varied ? this.revival : undefined);
    this.plans.delete(key);
    this.plans.set(key, { plan, ground: this.ground });
    this.planned += performance.now() - began;
    // Yesterday, today and tomorrow are all anyone needs; the oldest go first.
    while (this.plans.size > this.names().length * 3) this.plans.delete(this.plans.keys().next().value!);
    return plan;
  }

  private mind(name: string, day = this.mindDay ?? 0): Mind {
    this.setDay(day);
    let mind = this.minds.get(name);
    if (!mind) {
      // A character gets a private stream, so adding another NPC cannot shift
      // Ray's fidgets or chore pauses. The same farm day therefore feels
      // consistent after reload while remaining different tomorrow.
      mind = new Mind(NPC_TEMPERAMENTS[name], mulberry32(daySeed(`${name}:mind`, day)));
      this.minds.set(name, mind);
    }
    return mind;
  }

  private open(area: string, p: Point): boolean {
    if (!this.live || this.live.area !== area) return true;
    const { grid } = this.live;
    const tx = Math.floor(p.x / grid.tile);
    const ty = Math.floor(p.y / grid.tile);
    return tx >= 0 && ty >= 0 && tx < grid.width && ty < grid.height && !grid.blocked.has(`${tx},${ty}`);
  }

  update(
    now: number,
    delta: number,
    day: number,
    hour: number,
    area: string,
    farmer: FarmerView,
    nodes: Map<string, WalkerNode>,
    allowed: (name: string) => boolean,
    reducedMotion: boolean,
    /** Someone the farmer has tapped and is walking over to: they wait for him. */
    waitingFor: string | null,
    say: (name: string, what: Says) => void,
    /** Someone says a line to their chat partner: shown as a bubble over them for `ms`. */
    speak: (name: string, partner: string, text: string, ms: number) => void,
    cityView?: CityView,
  ): void {
    const dt = Math.min(delta, 100);
    this.planned = 0;
    const gameHours = day * 24 + hour;
    const night = hour >= 22 || hour < 5;
    // Establish the day's streams before any NPC is asked for its mind. Calls
    // later in this frame (chat setup and speech completion) use the same
    // seeded social stream.
    this.setDay(day);
    this.lastDay = day;
    this.lastHour = hour;

    if (this.talk && (now > this.talk.until || (farmer.walking && Math.hypot(farmer.x - this.talk.at.x, farmer.y - this.talk.at.y) > TALK_REACH))) {
      this.talk = null;
    }

    const shown: { name: string; x: number; y: number; mind: Mind; doing: string }[] = [];
    const fishing: Fisher[] = [];
    for (const name of this.names()) {
      const node = nodes.get(name);
      if (!node) continue;
      if (this.held.has(name)) continue;
      const mind = this.mind(name, day);
      const at = (lagMs: number) => this.scheduled(name, gameHours - lagMs / (this.clockMsPerHour ?? this.msPerHour), reducedMotion);
      const lag = mind.behind();
      const seen = at(lag);
      const here = seen.area === area && !seen.indoors && allowed(name);
      node.sprite.setVisible(here);
      node.shadow.setVisible(here);
      if (cityView) {
        // Visibility means "in town" for walkToPerson and the market. Keep the absolute
        // clock and position live even when Phaser can skip animation, AI and rendering.
        // Pad for heads, rods and sidesteps. Free-camera pans must not interrupt a talk
        // or a walk to the farmer, including the catch-up after a long conversation.
        const awake = here && (inView(cityView, seen.x - 64, seen.y - 64, 128, 128)
          || Math.hypot(seen.x - farmer.x, seen.y - farmer.y) < OVERHEAR_REACH
          || waitingFor === name || this.talk?.name === name || mind.chatting() || lag > 0);
        if (node.sprite.active !== awake) {
          node.sprite.setActive(awake);
          node.sprite.cameraFilter = node.shadow.cameraFilter = awake ? 0 : node.sprite.scene.cameras.main.id;
          if (!awake) {
            mind.reset();
            this.keys.delete(name);
          }
        }
        if (!awake) {
          if (here) node.sprite.setPosition(Math.round(seen.x), Math.round(seen.y));
          continue;
        }
      }
      if (!here) {
        mind.reset();
        this.keys.delete(name);
        continue;
      }

      if (reducedMotion) {
        // Standing at their station, only turning to the farmer when he is close: nothing walks.
        const pose = lag === 0 ? seen : at(0);
        const dx = farmer.x - pose.x;
        const dy = farmer.y - pose.y;
        const near = Math.hypot(dx, dy) < NOTICE_REACH;
        const facing = near ? facingToward(dx, dy, pose.facing) : pose.facing;
        this.place(node, pose.x, pose.y);
        if (node.sprite.anims.isPlaying) node.sprite.anims.stop();
        if (node.sprite.frame.name !== this.standing[facing]) node.sprite.setFrame(this.standing[facing]);
        this.keys.delete(name);
        if (Math.hypot(dx, dy) < GREET_REACH && now - (this.greetedAt.get(name) ?? Number.NEGATIVE_INFINITY) > GREET_COOLDOWN_MS) {
          this.greetedAt.set(name, now);
          say(name, "greet");
        }
        continue;
      }

      const others: Other[] = [];
      for (const [other, otherNode] of nodes) {
        const sprite = otherNode.sprite;
        if (other === name || !sprite.visible) continue;
        // Even idle glances only reach 110px. Leave margin for steering and chat detours.
        if (cityView && (Math.abs(sprite.x - seen.x) > 192 || Math.abs(sprite.y - seen.y) > 192)) continue;
        others.push({ name: other, x: sprite.x, y: sprite.y });
      }
      const look = mind.step({
        now,
        dt,
        night,
        scheduled: (ms) => ms === lag ? seen : at(ms),
        farmer,
        talking: this.talk?.name === name || waitingFor === name,
        others,
        open: (p) => this.open(area, p),
      });
      // Catching up can carry them through a door this very frame: they are on the other map now.
      if (look.area !== area) {
        node.sprite.setVisible(false);
        node.shadow.setVisible(false);
        mind.reset();
        this.keys.delete(name);
        continue;
      }
      // Someone sitting on a bench walked to the open pavement in front of it and sits up onto it.
      const lift = this.seatLift(node, look.anim === "sit" ? look.seat ?? DEFAULT_SEAT : null);
      this.place(node, look.x, look.y, lift);
      shown.push({ name, x: look.x, y: look.y, mind, doing: look.anim });
      if (look.says) say(name, look.says);
      // Someone fishing sideways to the water is animated by the angler rig (their casts, bites and catches),
      // not by the looped chore here.
      if (look.anim === "fish" && (look.facing === "left" || look.facing === "right")) {
        fishing.push({ name, x: look.x, y: look.y, facing: look.facing, sprite: node.sprite });
        this.keys.delete(name);
        continue;
      }

      // Town sheets have reach/idle instead of the farmer's chore clips. Retrying
      // a missing clip on every frame floods the WebView console.
      const requested = `${look.anim}_${look.facing}`;
      const reach = `reach_${look.facing}`;
      const key = !cityView || node.sprite.anims.exists(requested) ? requested
        : look.anim !== "sit" && node.sprite.anims.exists(reach) ? reach : `idle_${look.facing}`;
      const timeScale = look.anim === "walk" ? look.walkSpeed / WALK_TIMED_FOR : look.animRate;
      const chore = look.anim !== "walk" && look.anim !== "idle" && look.anim !== "sit";
      if (!this.hooked.has(node.sprite)) {
        this.hooked.add(node.sprite);
        // Nobody works like a metronome: a fresh pause before every swing of the can or pull at a plant.
        node.sprite.on(Phaser.Animations.Events.ANIMATION_REPEAT, (anim: Phaser.Animations.Animation) => {
          if (!anim.key.startsWith("walk_") && !anim.key.startsWith("idle_") && !anim.key.startsWith("sit_")) node.sprite.anims.repeatDelay = this.mind(name).choreRest();
        });
      }
      if (key !== this.keys.get(name) || !node.sprite.anims.isPlaying) {
        const current = node.sprite.anims.currentAnim;
        const localFrame = current?.key.startsWith("walk_") && node.sprite.anims.currentFrame
          ? current.frames.indexOf(node.sprite.anims.currentFrame)
          : -1;
        const turning = look.anim === "walk" && localFrame >= 0;
        node.sprite.play({
          key,
          repeat: -1,
          repeatDelay: chore ? mind.choreRest() : 0,
          timeScale,
          // Breathing out of step with everyone else.
          startFrame: turning
            ? Math.max(0, localFrame - 1)
            : look.anim === "idle" ? Math.floor(Math.random() * 3) : 0,
        });
        this.keys.set(name, key);
      } else {
        node.sprite.anims.timeScale = timeScale;
      }
    }

    this.fishing = fishing;
    this.lastShown = shown.map(({ name, x, y, doing }) => ({ name, x, y, doing }));
    if (!reducedMotion && !night && now >= this.nextChatCheck) {
      this.nextChatCheck = now + CHAT_CHECK_MS;
      const chat = pickChat(shown, now, this.lastTalked, this.socialRandom, (p) => this.open(area, p));
      if (chat) this.beginChat(chat, hour, now, shown, farmer);
      else this.maybeGreet(shown, now);
    }
    this.speakLines(now, speak);
    this.speakPassing(now, speak);
    this.planAhead(day, hour);
  }

  /** Late in the day, makes tomorrow's plans one or two a frame, so midnight finds them ready. */
  private planAhead(day: number, hour: number): void {
    if (hour < PLAN_AHEAD_FROM_HOUR) return;
    for (const name of this.names()) {
      if (this.planned >= PLAN_MS_PER_FRAME) return;
      const have = this.plans.get(`${name}:${day + 1}`);
      if (have && have.ground === this.ground) continue;
      this.plan(name, day + 1);
    }
  }

  /** Two people set off to meet: what they will say is settled now, and starts when they are face to face. */
  private beginChat(
    pair: { a: string; b: string; meetA: Point; meetB: Point },
    hour: number,
    now: number,
    shown: { name: string; x: number; y: number; doing: string }[],
    farmer: FarmerView,
  ): void {
    const pairKey = [pair.a, pair.b].sort().join("|");
    // Ray, Pierre and Ivy have their own written lines for each other; everyone else is made up on the spot.
    const written = talkers().includes(pair.a) && talkers().includes(pair.b);
    let script: Chat | null;
    if (written) {
      script = composeChat(pair.a, pair.b, hour, this.socialRandom, this.lastTopic.get(pairKey), this.rainyDays.has(this.lastDay));
    } else {
      const at = { x: (pair.meetA.x + pair.meetB.x) / 2, y: (pair.meetA.y + pair.meetB.y) / 2 };
      const nearby: Nearby[] = shown
        .filter((p) => p.name !== pair.a && p.name !== pair.b && Math.hypot(p.x - at.x, p.y - at.y) < NEARBY_REACH)
        .map((p) => ({ name: p.name, doing: p.doing, place: this.placeOf(p.name, this.lastDay, hour) }));
      const farmerNear = Math.hypot(farmer.x - at.x, farmer.y - at.y) < OVERHEAR_REACH;
      script = this.townTalk.chat(pair.a, pair.b, this.momentFor(pair.a, nearby, farmerNear, pair.b));
    }
    // Anyone without lines just turns to each other for a moment, as before.
    const talkMs = script ? script.duration + 1500 : 2500 + this.socialRandom() * 2000;
    this.mind(pair.a).startChat(pair.b, talkMs, now, pair.meetA);
    this.mind(pair.b).startChat(pair.a, talkMs, now, pair.meetB);
    if (script) {
      this.lastTopic.set(pairKey, script.topic);
      this.conversations.push({ a: pair.a, b: pair.b, chat: script, startedAt: null, said: 0 });
    }
  }

  /** Two people walking past each other say a word, without stopping. */
  private maybeGreet(shown: { name: string; x: number; y: number; mind: Mind }[], now: number): void {
    // Not anyone already stopped for a chat, or waiting on the farmer: their bubbles are spoken for.
    const about = shown.filter((p) => !p.mind.chatting() && !p.mind.talking());
    for (let i = 0; i < about.length; i++) {
      for (let j = i + 1; j < about.length; j++) {
        const a = about[i];
        const b = about[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) > PASSING_REACH) continue;
        const key = [a.name, b.name].sort().join("|");
        if (now - (this.passedAt.get(key) ?? Number.NEGATIVE_INFINITY) < PASSING_COOLDOWN_MS) continue;
        this.passedAt.set(key, now);
        if (this.socialRandom() > 0.5) continue;
        const lines = this.townTalk.greeting(a.name, b.name, this.momentFor(a.name, [], false, b.name));
        if (lines.length === 0) continue;
        this.townTalk.noteMet(a.name, b.name);
        let at = 0;
        this.passing.push({
          lines: lines.map(({ who, text }) => {
            const line = { who, partner: who === a.name ? b.name : a.name, text, at };
            at += 1500;
            return line;
          }),
          started: now,
          said: 0,
        });
        return;
      }
    }
  }

  private speakPassing(now: number, speak: (name: string, partner: string, text: string, ms: number) => void): void {
    this.passing = this.passing.filter((p) => {
      while (p.said < p.lines.length && now - p.started >= p.lines[p.said].at) {
        const line = p.lines[p.said];
        speak(line.who, line.partner, line.text, 1400);
        p.said += 1;
      }
      return p.said < p.lines.length;
    });
  }

  /** Each line of every chat in turn, once both have walked up; a chat that falls through is dropped. */
  private speakLines(now: number, speak: (name: string, partner: string, text: string, ms: number) => void): void {
    this.conversations = this.conversations.filter((talk) => {
      const a = this.mind(talk.a);
      const b = this.mind(talk.b);
      if (talk.startedAt === null) {
        if (a.talking() && b.talking()) talk.startedAt = now;
        return a.chatting() && b.chatting();
      }
      if (!a.talking() || !b.talking()) return false;
      const elapsed = now - talk.startedAt;
      const { lines } = talk.chat;
      while (talk.said < lines.length && elapsed >= lines[talk.said].at) {
        const line = lines[talk.said];
        const next = lines[talk.said + 1];
        speak(line.who, line.who === talk.a ? talk.b : talk.a, line.text, (next ? next.at - line.at : BUBBLE_LINGER_MS + 1500) - 100);
        talk.said += 1;
      }
      return elapsed < talk.chat.duration + BUBBLE_LINGER_MS;
    });
  }

  /** How far onto the seat someone is, easing toward it (or back to where they stood) a little each frame. */
  private seatLift(node: WalkerNode, seat: Point | null): Point {
    const now = this.lifts.get(node) ?? { x: 0, y: 0 };
    const to = seat ?? { x: 0, y: 0 };
    const dx = to.x - now.x;
    const dy = to.y - now.y;
    const gap = Math.hypot(dx, dy);
    if (gap === 0) return now;
    const k = Math.min(1, SEAT_STEP / gap);
    const next = { x: now.x + dx * k, y: now.y + dy * k };
    this.lifts.set(node, next);
    return next;
  }

  private place(node: WalkerNode, x: number, y: number, lift: Point = { x: 0, y: 0 }): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    node.sprite.setPosition(rx + Math.round(lift.x), ry + Math.round(lift.y));
    // Phaser queues a sort of the entire display list even on equal depth writes.
    if (node.sprite.depth !== ry) node.sprite.setDepth(ry);
    node.shadow.setPosition(rx + 1 + Math.round(lift.x), ry + 1 + Math.round(lift.y));
  }
}
