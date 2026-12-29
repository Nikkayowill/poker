import { ENEMIES, WEAPONS } from "../content";
import { wallsWithDoors } from "../sim";
import { TOWN_ARENA } from "../town";
import type { Arena, EnemyState, GrenadeState, ProjectileState, SimEvent, SimState, SpitState, Vec, Wall } from "../types";

/** A guest never steps the sim, so a snapshot leaves out what only stepping needs and the map it already has. */

type ExtraEnemy = Partial<Pick<EnemyState, "frozen" | "burning" | "pace" | "spitWind" | "act" | "guard" | "breaching" | "move" | "haste">>;

/** id, kind, x, y, facing, health, max health, hurt, stagger, strike, and the rare fields if it has any. */
type EnemyRow = [number, string, number, number, number, number, number, number, number, number, ExtraEnemy | 0];

type BulletRow = Pick<ProjectileState, "id" | "owner" | "pos" | "vel" | "tint" | "travelled" | "maxRange"> & Partial<Pick<ProjectileState, "from" | "shape" | "precise">>;

/** Left out of `rest`: rebuilt by the guest, sent in a smaller form, or only needed to step the sim. */
const NOT_SENT = ["arena", "walls", "enemies", "projectiles", "grenades", "spits", "wave", "events", "rng", "nextId"] as const;

type Dropped = (typeof NOT_SENT)[number];

interface SnapshotBody {
  /** 2 is the Town Square. A host from before the town leaves it out. */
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

/** More zombies than any round queues, so a forged count cannot ask for a huge array. */
const MAX_QUEUED = 5000;

function fail(what: string): never {
  throw new Error(`Bad snapshot: ${what}`);
}

function isVec(value: unknown): value is Vec {
  return typeof value === "object" && value !== null && Number.isFinite((value as Vec).x) && Number.isFinite((value as Vec).y);
}

const EXTRA_KINDS: Record<keyof ExtraEnemy, "number" | "string" | "object"> = {
  frozen: "number", burning: "number", pace: "number", spitWind: "number", haste: "number",
  guard: "string", breaching: "string", act: "object", move: "object",
};

/** Only the fields a host may add, so none can replace the kind or place already checked. */
function knownExtras(extra: ExtraEnemy): ExtraEnemy {
  return Object.fromEntries(Object.entries(EXTRA_KINDS).flatMap(([key, kind]) => {
    const value = Object.hasOwn(extra, key) ? extra[key as keyof ExtraEnemy] : null;
    return value !== null && typeof value === kind ? [[key, value]] : [];
  }));
}

/** The scene looks up a zombie's kind and draws at its place, and throws on one it does not know. */
function isDrawable(event: unknown): event is SimEvent {
  const { type, defId, pos } = (event ?? {}) as { type?: unknown; defId?: unknown; pos?: unknown };
  return typeof type === "string"
    && (defId === undefined || (typeof defId === "string" && Object.hasOwn(ENEMIES, defId)))
    && (pos === undefined || isVec(pos));
}

function enemyFromRow(row: EnemyRow): EnemyState {
  if (!Array.isArray(row) || row.length < 11) fail("enemy row");
  const [id, defId, x, y, facing, health, maxHealth, hurt, stagger, strike, extra] = row;
  // Drawing looks the kind up and throws on one it does not know.
  if (typeof id !== "number" || !Object.hasOwn(ENEMIES, defId) || !Number.isFinite(x) || !Number.isFinite(y)) fail("enemy");
  const enemy: EnemyState = { id, defId, pos: { x, y }, facing, health, maxHealth, cooldown: 0, hurt, stagger, strike };
  return extra ? { ...enemy, ...knownExtras(extra) } : enemy;
}

function bulletFromRow(row: BulletRow): ProjectileState {
  if (!isVec(row.pos) || !isVec(row.vel)) fail("bullet");
  return { ...row, damage: 0, precision: 0, knockback: 0, stagger: 0 };
}

/** The walls are rebuilt only when a door opens or the map changes. `farm` is the map a run starts on. */
export function snapshotDecoder(farm: Arena): (body: unknown, events: readonly unknown[]) => SimState {
  let arena = farm;
  let doorKey = "";
  let walls: Wall[] = wallsWithDoors(arena, []);
  return (raw, events) => {
    const body = raw as SnapshotBody;
    if (!body || !body.rest || !body.wave || !Array.isArray(body.enemies) || !Array.isArray(body.projectiles) || !Array.isArray(body.grenades) || !Array.isArray(body.spits)) fail("shape");
    if (!Array.isArray(body.rest.players) || body.rest.players.length === 0 || !body.rest.players.every((p) => isVec(p.pos))) fail("players");
    // The frame loop reads these every frame, so a hole in one would stop the guest's game.
    if (!body.rest.players.every((p) => Array.isArray(p.weaponIds) && p.weaponIds.every((id) => Object.hasOwn(WEAPONS, id)) && Array.isArray(p.ammo))) fail("player guns");
    if (![...body.grenades, ...body.spits].every((thrown) => isVec(thrown?.pos))) fail("thrown");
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
      wave: { number: body.wave.number, queue: new Array<string>(Math.min(MAX_QUEUED, Math.max(0, Math.floor(body.wave.left) || 0))).fill(""), spawnIn: body.wave.spawnIn, breakLeft: body.wave.breakLeft },
      enemies: body.enemies.map(enemyFromRow),
      projectiles: body.projectiles.map(bulletFromRow),
      grenades: body.grenades,
      spits: body.spits,
      events: events.filter(isDrawable),
      rng: 0,
      nextId: 0,
    };
  };
}
