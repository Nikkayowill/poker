import { wallsWithDoors } from "../sim";
import { TOWN_ARENA } from "../town";
import type { Arena, EnemyState, GrenadeState, ProjectileState, SimEvent, SimState, SpitState, Vec, Wall } from "../types";

/**
 * The state of a run, small enough to send fifteen times a second.
 *
 * A guest never steps the sim, so a snapshot leaves out what only stepping needs (the random seed, the id
 * counter, each zombie's bite cooldown, the pierce list on a bullet) and what the guest already has (the map and
 * its walls). Zombies are the bulk of it, so each is one short row of numbers. Everything else is sent as it is,
 * rounded to two places.
 */

type ExtraEnemy = Partial<Pick<EnemyState, "frozen" | "burning" | "pace" | "spitWind" | "act" | "guard" | "breaching" | "move" | "haste">>;

/** id, kind, x, y, facing, health, max health, hurt, stagger, strike, and the rare fields if it has any. */
type EnemyRow = [number, string, number, number, number, number, number, number, number, number, ExtraEnemy | 0];

type BulletRow = Pick<ProjectileState, "id" | "owner" | "pos" | "vel" | "tint" | "travelled" | "maxRange"> & Partial<Pick<ProjectileState, "from" | "shape" | "precise">>;

type Dropped = "arena" | "walls" | "enemies" | "projectiles" | "grenades" | "spits" | "wave" | "events" | "rng" | "nextId";

const NOT_SENT: readonly Dropped[] = ["arena", "walls", "enemies", "projectiles", "grenades", "spits", "wave", "events", "rng", "nextId"];

export interface SnapshotBody {
  /** Which map the run is on: 2 is the Town Square the bus goes to, anything else the farm. A host from before the town leaves it out. */
  chapter?: number;
  rest: Omit<SimState, Dropped>;
  wave: { number: number; left: number; spawnIn: number; breakLeft: number };
  enemies: EnemyRow[];
  projectiles: BulletRow[];
  grenades: GrenadeState[];
  spits: SpitState[];
}

const r1 = (n: number): number => Math.round(n * 10) / 10;
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** A copy with every number rounded to two places and nothing left undefined. */
function tidy<T>(value: T): T {
  if (typeof value === "number") return r2(value) as T;
  if (Array.isArray(value)) return value.map(tidy) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) if (item !== undefined) out[key] = tidy(item);
    return out as T;
  }
  return value;
}

function enemyRow(e: EnemyState): EnemyRow {
  const extra: ExtraEnemy = {};
  if (e.frozen) extra.frozen = r2(e.frozen);
  if (e.burning) extra.burning = r2(e.burning);
  if (e.pace !== undefined) extra.pace = r2(e.pace);
  if (e.spitWind) extra.spitWind = r2(e.spitWind);
  if (e.act) extra.act = tidy(e.act);
  if (e.guard) extra.guard = e.guard;
  if (e.breaching) extra.breaching = e.breaching;
  if (e.move) extra.move = tidy(e.move);
  if (e.haste) extra.haste = r2(e.haste);
  return [e.id, e.defId, r1(e.pos.x), r1(e.pos.y), r2(e.facing), r1(e.health), r1(e.maxHealth), r2(e.hurt), r2(e.stagger), r2(e.strike), Object.keys(extra).length > 0 ? extra : 0];
}

function bulletRow(p: ProjectileState): BulletRow {
  const row: BulletRow = { id: p.id, owner: p.owner, pos: tidy(p.pos), vel: tidy(p.vel), tint: p.tint, travelled: r1(p.travelled), maxRange: r1(p.maxRange) };
  if (p.from) row.from = tidy(p.from);
  if (p.shape) row.shape = p.shape;
  if (p.precise) row.precise = true;
  return row;
}

export function encodeSnapshot(state: SimState): SnapshotBody {
  const { enemies, projectiles, grenades, spits, wave } = state;
  const rest: Partial<SimState> = { ...state };
  for (const key of NOT_SENT) delete rest[key];
  return {
    chapter: state.arena.chapter ?? 1,
    rest: tidy(rest as SnapshotBody["rest"]),
    wave: { number: wave.number, left: wave.queue.length, spawnIn: r2(wave.spawnIn), breakLeft: r2(wave.breakLeft) },
    enemies: enemies.map(enemyRow),
    projectiles: projectiles.map(bulletRow),
    grenades: tidy(grenades),
    spits: tidy(spits),
  };
}

export function encodeEvents(events: readonly SimEvent[]): unknown[] {
  return events.map((event) => tidy(event));
}

function fail(what: string): never {
  throw new Error(`Bad snapshot: ${what}`);
}

function isVec(value: unknown): value is Vec {
  return typeof value === "object" && value !== null && Number.isFinite((value as Vec).x) && Number.isFinite((value as Vec).y);
}

function enemyFromRow(row: EnemyRow): EnemyState {
  if (!Array.isArray(row) || row.length < 11) fail("enemy row");
  const [id, defId, x, y, facing, health, maxHealth, hurt, stagger, strike, extra] = row;
  if (typeof id !== "number" || typeof defId !== "string" || !Number.isFinite(x) || !Number.isFinite(y)) fail("enemy");
  const enemy: EnemyState = { id, defId, pos: { x, y }, facing, health, maxHealth, cooldown: 0, hurt, stagger, strike };
  if (extra) Object.assign(enemy, extra);
  return enemy;
}

function bulletFromRow(row: BulletRow): ProjectileState {
  if (!isVec(row.pos) || !isVec(row.vel)) fail("bullet");
  return { ...row, damage: 0, precision: 0, knockback: 0, stagger: 0 };
}

/**
 * Turns snapshots back into a sim state the scene can draw. The walls only change when a door opens or the bus
 * changes the map, so they are rebuilt then and not on every snapshot. `farm` is the map a run starts on.
 */
export function snapshotDecoder(farm: Arena): (body: unknown, events: readonly unknown[]) => SimState {
  let arena = farm;
  let doorKey = "";
  let walls: Wall[] = wallsWithDoors(arena, []);
  return (raw, events) => {
    const body = raw as SnapshotBody;
    if (!body || !body.rest || !body.wave || !Array.isArray(body.enemies) || !Array.isArray(body.projectiles) || !Array.isArray(body.grenades) || !Array.isArray(body.spits)) fail("shape");
    if (!Array.isArray(body.rest.players) || body.rest.players.length === 0 || !body.rest.players.every((p) => isVec(p.pos))) fail("players");
    const wanted = body.chapter === 2 ? TOWN_ARENA : farm;
    const key = (body.rest.doorsOpen ?? []).join("|");
    if (wanted !== arena || key !== doorKey) {
      arena = wanted;
      doorKey = key;
      walls = wallsWithDoors(arena, body.rest.doorsOpen);
    }
    return {
      ...body.rest,
      arena,
      walls,
      wave: { number: body.wave.number, queue: new Array<string>(Math.max(0, body.wave.left)).fill(""), spawnIn: body.wave.spawnIn, breakLeft: body.wave.breakLeft },
      enemies: body.enemies.map(enemyFromRow),
      projectiles: body.projectiles.map(bulletFromRow),
      grenades: body.grenades,
      spits: body.spits,
      events: events as SimEvent[],
      rng: 0,
      nextId: 0,
    };
  };
}
