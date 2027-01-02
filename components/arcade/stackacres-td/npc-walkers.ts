import { FARM_GATE } from "@/lib/stackacres-td/npc-townsfolk";
import { RayWalk } from "@/lib/stackacres-td/ray-walk";
import { gatheringNow } from "@/lib/stackacres/gatherings";
import { gatheringHeart } from "@/lib/stackacres-td/gathering-dressing";
import Phaser from "phaser4";
import { INSTITUTION_IDS, type CommunitySupply } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, type RevivalStages } from "@/lib/stackacres/revival";
import { preparePaths, type Grid, type Point } from "@/lib/stackacres-td/movement";
import { offTheRoad } from "@/lib/stackacres-td/town-car";
import { inView, type CityView } from "./city-view";
import type { Fisher } from "./angler-rig";
import { Mind, NOTICE_REACH, GREET_REACH, pickChat, facingToward, type Other } from "@/lib/stackacres-td/npc-mind";
import { composeChat, talkers, type Chat, type Topic } from "@/lib/stackacres-td/npc-talk";
import { TownTalk, type Moment, type Nearby } from "@/lib/stackacres-td/town-talk";
import { closedForGathering } from "@/lib/stackacres-td/gathering-dressing";
import {
  areaMapOf,
  daySeed,
  ownStations,
  planDay,
  poseOn,
  stationNameOn,
  type AreaMap,
  type AreaSpecForRoutines,
  type DayPlan,
  type Dir,
  type Pose,
} from "@/lib/stackacres-td/npc-routine";
import { NPC_ROUTINES, NPC_TEMPERAMENTS, scheduleFor, type FarmSchedule, type RayRole } from "@/lib/stackacres-td/npc-schedules";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { mulberry32 } from "@/lib/seeded-random";

const WALK_TIMED_FOR = 40;
/** Where the hands are, from the feet, for each way someone can face. */
const HANDS: Record<Dir, Point> = { down: { x: 0, y: -6 }, up: { x: 0, y: -13 }, left: { x: -8, y: -8 }, right: { x: 8, y: -8 } };
const CHAT_CHECK_MS = 1000;
const GREET_COOLDOWN_MS = 90_000;
const PASSING_REACH = 40;
/** How far from the middle of a gathering someone still counts as at it, in map pixels. */
const GATHERING_REACH = 190;
const PASSING_COOLDOWN_MS = 70_000;
const NEARBY_REACH = 150;
const OVERHEAR_REACH = 120;
const TALK_REACH = 48;

const DEFAULT_SEAT = { x: 0, y: -16 };
const SEAT_STEP = 2;

interface WalkerNode {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
}

interface FarmerView extends Point {
  walking: boolean;
}

type Says = "greet";

interface Conversation {
  a: string;
  b: string;
  chat: Chat;
  startedAt: number | null;
  said: number;
}

const PLAN_MS_PER_FRAME = 3;
const PLAN_AHEAD_FROM_HOUR = 20;

const BUBBLE_LINGER_MS = 1200;

function sameBlocked(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const key of a) if (!b.has(key)) return false;
  return true;
}

export function keepsRoutine(name: string): boolean {
  return Object.hasOwn(NPC_ROUTINES, name);
}

export class NpcWalkers {
  private plans = new Map<string, { plan: DayPlan; revision: number }>();
  private baseMaps = new WeakMap<AreaSpecForRoutines, AreaMap>();
  private grids = new Map<string, Grid>();
  private routes = new WeakMap<Grid, ReturnType<typeof preparePaths>>();
  private revision = 0;
  private cityPaths?: ReturnType<typeof preparePaths>;
  /** Refresh known plans over several frames when paths, weather or schedules change. */
  private planned = 0;
  private minds = new Map<string, Mind>();
  private keys = new Map<string, string>();
  private hooked = new WeakSet<Phaser.GameObjects.Sprite>();
  private lifts = new WeakMap<WalkerNode, Point>();
  private live: { area: string; grid: Grid } | null = null;
  private schedule: FarmSchedule = scheduleFor(null);
  private ownStations: ReturnType<typeof ownStations> | null = null;
  private msPerHour = 3_600_000;
  private varied = true;
  private clockMsPerHour: number | null = null;
  private lastTalked = new Map<string, number>();
  private lastTopic = new Map<string, Topic>();
  private conversations: Conversation[] = [];
  private nextChatCheck = 0;
  private talk: { name: string; at: Point; until: number } | null = null;
  private greetedAt = new Map<string, number>();
  private mindDay: number | null = null;
  private socialRandom = mulberry32(0);
  private townTalk = new TownTalk(() => this.socialRandom());
  private passedAt = new Map<string, number>();
  private passing: { lines: { who: string; partner: string; text: string; at: number }[]; started: number; said: number }[] = [];
  private lastDay = 0;
  private lastHour = 12;
  private fishing: Fisher[] = [];
  private lastShown: { name: string; x: number; y: number; doing: string }[] = [];

  private rayWalk: RayWalk | null = null;

  private rayRole: RayRole = "farmer";
  private greenhouse: GreenhouseSite | null = null;

  setRayRole(role: RayRole) {
    if (role === this.rayRole) return;
    this.rayRole = role;
    // Let him finish the last visit on foot. Loading a settled save starts him in town.
    if (role === "guide") this.rayWalk = new RayWalk();
    else if (role === "farmer" || this.live?.area !== "homestead") this.rayWalk = null;
    this.setGreenhouse(this.greenhouse);
    this.minds.get("ray")?.reset();
  }

  private setDay(day: number): void {
    if (this.mindDay === day) return;
    this.mindDay = day;
    this.minds.clear();
    this.socialRandom = mulberry32(daySeed("npc-social", day));
    this.townTalk.setDay(day);
  }

  /** The area someone's day has them in now, whether or not it is the one on screen. */
  areaOf(name: string): string | undefined {
    return this.pose(name, this.lastDay, this.lastHour, true)?.area;
  }

  private placeOf(name: string, day: number, hour: number): string | undefined {
    if (!this.schedule.routines[name]) return undefined;
    const kept = stationNameOn((d) => this.plan(name, d), day * 24 + hour);
    const tail = kept.split("-").slice(1).join("-").replace(/-\d+$/, "");
    return tail || undefined;
  }

  /** In among what is set out in the square for the gathering that is on, and not still walking in. */
  private atGathering(name: string): boolean {
    const gathering = gatheringNow(this.lastDay, this.lastHour, this.rainyDays.has(this.lastDay));
    if (!gathering) return false;
    const pose = this.pose(name, this.lastDay, this.lastHour, false);
    const heart = gatheringHeart(gathering.id);
    return pose?.area === "city" && Math.hypot(pose.x - heart.x, pose.y - heart.y) < GATHERING_REACH;
  }

  private momentFor(name: string, nearby: Nearby[], farmerNear: boolean, partner?: string): Moment {
    const supplied = this.supplied();
    return {
      hour: this.lastHour,
      day: this.lastDay,
      place: this.placeOf(name, this.lastDay, this.lastHour),
      nearby,
      farmerNear,
      metToday: partner ? this.townTalk.metTimes(name, partner) : 0,
      atGathering: this.atGathering(name) && (!partner || this.atGathering(partner)),
      shelvesBare: this.shelvesBare,
      rainy: this.rainyDays.has(this.lastDay),
      revival: this.revival,
      delivered: supplied.shelter + supplied.grocery,
      chapters: this.chaptersOf,
    };
  }

  /** Set by the scene: what the farmer has sent the town through the Supply Board. */
  supplied: () => CommunitySupply = () => ({ shelter: 0, grocery: 0 });

  /** Set by the scene: who is walking out to the farm on this day, if anyone. */
  visitorOn: (day: number) => string | null = () => null;

  /** Asked for every person on every frame, so the answer is kept for a second. */
  private visitor(day: number): string | null {
    const now = performance.now();
    if (this.visitKept && this.visitKept.day === day && now - this.visitKept.at < 1000) return this.visitKept.name;
    this.visitKept = { day, at: now, name: this.visitorOn(day) };
    return this.visitKept.name;
  }

  private visitKept: { day: number; at: number; name: string | null } | null = null;

  /** Set by the scene: how much of someone's own story has changed their day. */
  chaptersOf: (name: string) => number = () => 0;

  shelvesBare = false;

  constructor(
    private readonly specs: Map<string, AreaSpecForRoutines>,
    private readonly standing: Record<Dir, string>,
  ) {}

  anglers(): readonly Fisher[] {
    return this.fishing;
  }

  names(): string[] {
    return Object.keys(NPC_ROUTINES);
  }

  setLiveGrid(area: string, grid: Grid): void {
    this.live = { area, grid };
    const before = this.grids.get(area);
    if (before && before.width === grid.width && before.height === grid.height && before.tile === grid.tile
      && sameBlocked(before.blocked, grid.blocked)) return;
    this.grids.set(area, grid);
    if (area === "city") this.cityPaths = preparePaths(offTheRoad(grid));
    this.revision += 1;
  }

  setGreenhouse(site: GreenhouseSite | null): void {
    this.greenhouse = site;
    const next = scheduleFor(site, this.rayRole === "retired");
    if (next === this.schedule) return;
    this.schedule = next;
    this.ownStations = null;
    this.revision += 1;
  }

  setRainyDays(days: readonly number[]): void {
    const next = new Set(days);
    if (next.size === this.rainyDays.size && [...next].every((day) => this.rainyDays.has(day))) return;
    this.rainyDays = next;
    this.revision += 1;
  }

  private rainyDays = new Set<number>();

  setRevival(stages: RevivalStages): void {
    if (INSTITUTION_IDS.every((id) => stages[id] === this.revival[id])) return;
    this.revival = stages;
    this.revision += 1;
  }

  private revival: RevivalStages = FRESH_REVIVAL;

  setHourLength(ms: number): void {
    if (ms === this.msPerHour) return;
    this.msPerHour = ms;
    this.revision += 1;
  }

  /** A pinned dev clock ticking at `realMsPerHour`, or null for the farm clock. While pinned, every day is the routine
   *  to the letter. */
  setPinnedClock(realMsPerHour: number | null): void {
    this.clockMsPerHour = realMsPerHour;
    if (this.varied === (realMsPerHour === null)) return;
    this.varied = realMsPerHour === null;
    this.revision += 1;
  }

  clear(): void {
    for (const mind of this.minds.values()) mind.reset();
    for (const image of this.carried.values()) if (image.active) image.destroy();
    this.carried.clear();
    this.keys.clear();
    this.conversations = [];
    this.talk = null;
    this.nextChatCheck = 0;
  }

  talkTo(name: string, farmer: Point, now: number): void {
    if (keepsRoutine(name)) this.talk = { name, at: { ...farmer }, until: now + 45_000 };
  }

  pose(name: string, day: number, hour: number, reducedMotion: boolean): Pose | null {
    if (!keepsRoutine(name)) return null;
    return this.scheduled(name, day * 24 + hour, reducedMotion);
  }

  private scheduled(name: string, gameHours: number, reducedMotion: boolean): Pose {
    if (name === "ray" && this.rayWalk) return this.rayWalk.pose;
    return poseOn((day) => this.plan(name, day), gameHours, reducedMotion);
  }

  get planningBudgetSpent(): boolean {
    return this.planned >= PLAN_MS_PER_FRAME;
  }

  /** Off-screen legs still cross town. Build links on the first walk per grid,
   * then reuse them until the blocked tiles change. */
  private routeFor(grid: Grid): ReturnType<typeof preparePaths> {
    let route = this.routes.get(grid);
    if (!route) {
      let prepared: ReturnType<typeof preparePaths> | undefined;
      route = (from, to) => (prepared ??= preparePaths(grid))(from, to);
      this.routes.set(grid, route);
    }
    return route;
  }

  private plan(name: string, day: number): DayPlan {
    const routine = this.schedule.routines[name];
    const chapters = routine.settled ? this.chaptersOf(name) : 0;
    const visiting = this.varied && routine.visit !== undefined && this.visitor(day) === name;
    const key = `${name}:${day}:${chapters}:${visiting ? 1 : 0}`;
    const kept = this.plans.get(key);
    if (kept && (kept.revision === this.revision || this.planningBudgetSpent)) return kept.plan;
    const began = performance.now();
    const areas: Record<string, AreaMap> = {};
    for (const [area, spec] of this.specs) {
      let base = this.baseMaps.get(spec);
      if (!base) {
        base = areaMapOf(spec);
        base.route = this.routeFor(base.grid);
        this.baseMaps.set(spec, base);
      }
      areas[area] = base;
    }
    this.ownStations ??= ownStations(this.schedule.routines, this.schedule.stations, areas, closedForGathering);
    for (const [area, grid] of this.grids) {
      if (!areas[area]) continue;
      const inTown = area === "city" && this.live?.area === "city";
      areas[area] = { ...areas[area], grid, route: inTown ? this.cityPaths : this.routeFor(grid) };
    }
    const plan = planDay(routine, this.ownStations.get(name)!, areas, this.msPerHour, this.varied ? daySeed(name, day) : undefined, this.varied ? day : undefined, this.varied && this.rainyDays.has(day), this.varied ? this.revival : undefined, this.varied ? chapters : 0, visiting);
    this.plans.delete(key);
    this.plans.set(key, { plan, revision: this.revision });
    this.planned += performance.now() - began;
    while (this.plans.size > this.names().length * 3) this.plans.delete(this.plans.keys().next().value!);
    return plan;
  }

  private mind(name: string, day = this.mindDay ?? 0): Mind {
    this.setDay(day);
    let mind = this.minds.get(name);
    if (!mind) {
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
    reducedMotion: boolean,
    waitingFor: string | null,
    say: (name: string, what: Says) => void,
    speak: (name: string, partner: string, text: string, ms: number) => void,
    cityView?: CityView,
    underfoot: readonly Point[] = [],
  ): void {
    const dt = Math.min(delta, 100);
    this.planned = 0;
    const gameHours = day * 24 + hour;
    const night = hour >= 22 || hour < 5;
    // Start the day's streams before any NPC is asked for its mind, so later calls this frame use the same seeds.
    this.setDay(day);
    this.lastDay = day;
    this.lastHour = hour;

    if (this.talk && (now > this.talk.until || (farmer.walking && Math.hypot(farmer.x - this.talk.at.x, farmer.y - this.talk.at.y) > TALK_REACH))) {
      this.talk = null;
    }

    if (this.rayWalk && this.rayRole === "retired" && area !== "homestead") this.rayWalk = null;
    if (this.rayWalk && area === "homestead" && this.live?.area === area) {
      const talking = this.talk?.name === "ray" || waitingFor === "ray";
      if (this.rayRole === "retired") {
        if (this.rayWalk.walkHome(this.live.grid, FARM_GATE, now, dt, talking)) this.rayWalk = null;
      } else {
        this.rayWalk.step(this.live.grid, farmer, now, dt, talking);
      }
    }
    const shown: { name: string; x: number; y: number; mind: Mind; doing: string }[] = [];
    const fishing: Fisher[] = [];
    const carrying = new Set<string>();
    for (const name of this.names()) {
      const node = nodes.get(name);
      if (!node) continue;
      const mind = this.mind(name, day);
      const at = (lagMs: number) => this.scheduled(name, gameHours - lagMs / (this.clockMsPerHour ?? this.msPerHour), reducedMotion);
      const lag = mind.behind();
      const seen = at(lag);
      const here = seen.area === area && !seen.indoors;
      node.sprite.setVisible(here);
      node.shadow.setVisible(here);
      if (cityView) {
        // Visible means "in town", not on screen: clocks and positions stay live off camera, so a pan never
        // interrupts a talk or a walk.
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
        underfoot,
        open: (p) => this.open(area, p),
      });
      if (look.area !== area) {
        node.sprite.setVisible(false);
        node.shadow.setVisible(false);
        mind.reset();
        this.keys.delete(name);
        continue;
      }
      const lift = this.seatLift(node, look.anim === "sit" ? look.seat ?? DEFAULT_SEAT : null);
      this.place(node, look.x, look.y, lift);
      shown.push({ name, x: look.x, y: look.y, mind, doing: look.anim });
      if (look.says) say(name, look.says);
      if (look.anim === "fish" && (look.facing === "left" || look.facing === "right")) {
        fishing.push({ name, x: look.x, y: look.y, facing: look.facing, sprite: node.sprite });
        this.keys.delete(name);
        continue;
      }

      // Town sheets lack the farmer's chore clips, and retrying a missing clip every frame floods the WebView
      // console.
      // Both hands out, as for a shopping cart, with the thing drawn in them. Sheets without that walk just walk.
      const hands = `basket_${look.facing}`;
      const inHands = (look.anim === "walk" || look.anim === "idle") && node.sprite.anims.exists(hands) ? seen.carrying : undefined;
      if (inHands) {
        carrying.add(name);
        this.holdOut(name, node, inHands, look.facing);
      }
      const requested = inHands && look.anim === "walk" ? hands : `${look.anim}_${look.facing}`;
      const reach = `reach_${look.facing}`;
      const key = !cityView || node.sprite.anims.exists(requested) ? requested
        : look.anim !== "sit" && node.sprite.anims.exists(reach) ? reach : `idle_${look.facing}`;
      const timeScale = look.anim === "walk" ? look.walkSpeed / WALK_TIMED_FOR : look.animRate;
      const chore = look.anim !== "walk" && look.anim !== "idle" && look.anim !== "sit";
      if (!this.hooked.has(node.sprite)) {
        this.hooked.add(node.sprite);
        node.sprite.on(Phaser.Animations.Events.ANIMATION_REPEAT, (anim: Phaser.Animations.Animation) => {
          if (!anim.key.startsWith("walk_") && !anim.key.startsWith("basket_") && !anim.key.startsWith("idle_") && !anim.key.startsWith("sit_")) node.sprite.anims.repeatDelay = this.mind(name).choreRest();
        });
      }
      if (key !== this.keys.get(name) || !node.sprite.anims.isPlaying) {
        const current = node.sprite.anims.currentAnim;
        const localFrame = (current?.key.startsWith("walk_") || current?.key.startsWith("basket_")) && node.sprite.anims.currentFrame
          ? current.frames.indexOf(node.sprite.anims.currentFrame)
          : -1;
        const turning = look.anim === "walk" && localFrame >= 0;
        node.sprite.play({
          key,
          repeat: -1,
          repeatDelay: chore ? mind.choreRest() : 0,
          timeScale,
          startFrame: turning
            ? Math.max(0, localFrame - 1)
            : look.anim === "idle" ? Math.floor(Math.random() * 3) : 0,
        });
        this.keys.set(name, key);
      } else {
        node.sprite.anims.timeScale = timeScale;
      }
    }

    for (const [name, image] of this.carried) if (!carrying.has(name) && image.active) image.setVisible(false);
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

  private planAhead(day: number, hour: number): void {
    if (hour < PLAN_AHEAD_FROM_HOUR) return;
    for (const name of this.names()) {
      if (this.planningBudgetSpent) return;
      this.plan(name, day + 1);
    }
  }

  private beginChat(
    pair: { a: string; b: string; meetA: Point; meetB: Point },
    hour: number,
    now: number,
    shown: { name: string; x: number; y: number; doing: string }[],
    farmer: FarmerView,
  ): void {
    const pairKey = [pair.a, pair.b].sort().join("|");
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
    const talkMs = script ? script.duration + 1500 : 2500 + this.socialRandom() * 2000;
    this.mind(pair.a).startChat(pair.b, talkMs, now, pair.meetA);
    this.mind(pair.b).startChat(pair.a, talkMs, now, pair.meetB);
    if (script) {
      this.lastTopic.set(pairKey, script.topic);
      this.conversations.push({ a: pair.a, b: pair.b, chat: script, startedAt: null, said: 0 });
    }
  }

  private maybeGreet(shown: { name: string; x: number; y: number; mind: Mind }[], now: number): void {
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

  private carried = new Map<string, Phaser.GameObjects.Image>();

  /** Draws what someone is carrying at their hands: in front of them, or behind when they walk away. */
  private holdOut(name: string, node: WalkerNode, kind: string, facing: Dir): void {
    let image = this.carried.get(name);
    if (!image?.active) {
      image = node.sprite.scene.add.image(0, 0, "yard-decor", kind).setOrigin(0.5, 1).setScale(0.75);
      this.carried.set(name, image);
    }
    if (image.frame.name !== kind) image.setFrame(kind);
    const at = HANDS[facing];
    image.setPosition(node.sprite.x + at.x, node.sprite.y + at.y).setDepth(node.sprite.depth + (facing === "up" ? -0.5 : 0.5)).setVisible(true);
  }

  private place(node: WalkerNode, x: number, y: number, lift: Point = { x: 0, y: 0 }): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    node.sprite.setPosition(rx + Math.round(lift.x), ry + Math.round(lift.y));
    // Phaser re-sorts the whole display list even on equal depth writes.
    if (node.sprite.depth !== ry) node.sprite.setDepth(ry);
    node.shadow.setPosition(rx + 1 + Math.round(lift.x), ry + 1 + Math.round(lift.y));
  }
}
