import "server-only";
import { randomUUID } from "crypto";
import { ArcadeRequestError } from "./arcade-request";
import { adminClient } from "./supabase-admin";

/**
 * Lobby tables that players sit down at before a game starts: heads-up, Sit & Go and cribbage. Each has a tables
 * table, a players table and a few RPCs of the same shape, and an in-memory copy for tests and no-env dev that must
 * enforce the same guards.
 *
 * Money is never moved here. A null result means the guard failed: nothing was written, and nothing may be paid.
 */

/** The table refused this player: full, started, reserved, or they are already at it. */
export class TableNotJoinable extends ArcadeRequestError<never> {
  readonly name = "TableNotJoinable";

  constructor(message: string) {
    super(message, 409);
  }
}

type TableStatus = "waiting" | "active" | "completed" | "cancelled";

interface SeatedTable {
  id: string;
  hostId: string;
  status: TableStatus;
  version: number;
  winnerId: string | null;
  createdAt: string;
  startedAt: string | null;
  settledAt: string | null;
}

interface SeatedPlayer {
  seat: number;
  playerId: string;
  joinedAt: string;
}

type Row = Record<string, unknown>;

/** One condition on a database column, applied the same way to Postgres and to memory. */
type Filter =
  | ["eq" | "neq" | "lt" | "gte", string, string]
  | ["in", string, string[]]
  | ["null" | "notNull", string];

interface ListOptions {
  filters: Filter[];
  orderBy: string;
  ascending: boolean;
  limit?: number;
}

interface Config<TTable, TPlayer> {
  tables: string;
  players: string;
  rpc: { claim: string; leave: string; cancelEmpty: string };
  /** What an error calls one of these, as in "Could not load that heads-up table". */
  noun: string;
  columns: string[];
  playerColumns: string[];
  /** Columns that must come back as numbers whatever the driver sends. */
  numbers: string[];
  capacity: number;
  alreadySeated: string;
  /** Why this player may not sit at this waiting table, beyond it being full. Must match the claim RPC. */
  refuseSeat?: (table: TTable, playerId: string) => string | null;
  memory: { tables: Map<string, TTable>; players: Map<string, TPlayer[]> };
}

const camel = (column: string) => column.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase());
const snake = (property: string) => property.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toRow = (value: object): Row =>
  Object.fromEntries(Object.entries(value).map(([property, field]) => [snake(property), field]));

function matches(table: object, filter: Filter): boolean {
  const value = (table as Row)[camel(filter[1])];
  switch (filter[0]) {
    case "null": return value === null;
    case "notNull": return value !== null;
    case "in": return filter[2].includes(value as string);
    case "eq": return value === filter[2];
    // As in SQL, a comparison with null is never true.
    case "neq": return value !== null && value !== filter[2];
    case "lt": return value !== null && (value as string) < filter[2];
    case "gte": return value !== null && (value as string) >= filter[2];
  }
}

export function seatedTableStore<TTable extends SeatedTable, TPlayer extends SeatedPlayer>(
  config: Config<TTable, TPlayer>,
) {
  const { memory, noun } = config;
  const columns = config.columns.join(", ");

  function read<T>(row: Row, names: string[]): T {
    return Object.fromEntries(
      names.map((name) => {
        const value = row[name] ?? null;
        return [camel(name), value !== null && config.numbers.includes(name) ? Number(value) : value];
      }),
    ) as T;
  }
  const readTable = (row: unknown) => read<TTable>(row as Row, config.columns);
  const readPlayer = (row: unknown) => read<TPlayer>(row as Row, config.playerColumns);

  const playersInMemory = (tableId: string) =>
    [...(memory.players.get(tableId) ?? [])].sort((a, b) => a.seat - b.seat);

  function saveInMemory(table: TTable): TTable {
    memory.tables.set(table.id, structuredClone(table));
    return structuredClone(table);
  }

  async function list({ filters, orderBy, ascending, limit }: ListOptions): Promise<TTable[]> {
    const supabase = adminClient();
    if (!supabase) {
      const key = camel(orderBy) as keyof TTable;
      return [...memory.tables.values()]
        .filter((table) => filters.every((filter) => matches(table, filter)))
        .sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (ascending ? 1 : -1))
        .slice(0, limit)
        .map((table) => structuredClone(table));
    }
    let query = supabase.from(config.tables).select(columns);
    for (const filter of filters) {
      switch (filter[0]) {
        case "null": query = query.is(filter[1], null); break;
        case "notNull": query = query.not(filter[1], "is", null); break;
        case "in": query = query.in(filter[1], filter[2]); break;
        default: query = query.filter(filter[1], filter[0], filter[2]);
      }
    }
    const ordered = query.order(orderBy, { ascending });
    const { data, error } = await (limit === undefined ? ordered : ordered.limit(limit));
    if (error) throw new Error(`Could not load ${noun}s: ${error.message}`);
    return (data ?? []).map(readTable);
  }

  async function findOne(filters: Filter[]): Promise<TTable | null> {
    return (await list({ filters, orderBy: "created_at", ascending: false, limit: 1 }))[0] ?? null;
  }

  async function getById(id: string): Promise<TTable | null> {
    return findOne([["eq", "id", id]]);
  }

  /** Everyone seated, in seat order. */
  async function getPlayers(tableId: string): Promise<TPlayer[]> {
    const supabase = adminClient();
    if (!supabase) return playersInMemory(tableId);
    const { data, error } = await supabase
      .from(config.players)
      .select(config.playerColumns.join(", "))
      .eq("table_id", tableId)
      .order("seat", { ascending: true });
    if (error) throw new Error(`Could not load that ${noun}'s seats: ${error.message}`);
    return (data ?? []).map(readPlayer);
  }

  async function countPlayers(tableIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (tableIds.length === 0) return counts;
    const supabase = adminClient();
    if (!supabase) {
      for (const id of tableIds) counts.set(id, playersInMemory(id).length);
      return counts;
    }
    const { data, error } = await supabase.from(config.players).select("table_id").in("table_id", tableIds);
    if (error) throw new Error(`Could not count players at ${noun}s: ${error.message}`);
    for (const row of data ?? []) {
      const id = String(row.table_id);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }

  /** The tables this player has a seat at, newest first by `orderBy`. */
  async function listFor(playerId: string, filters: Filter[], orderBy = "created_at"): Promise<TTable[]> {
    const supabase = adminClient();
    let tableIds: string[];
    if (!supabase) {
      tableIds = [...memory.players]
        .filter(([, players]) => players.some((player) => player.playerId === playerId))
        .map(([id]) => id);
    } else {
      const { data, error } = await supabase.from(config.players).select("table_id").eq("player_id", playerId);
      if (error) throw new Error(`Could not load your ${noun}s: ${error.message}`);
      tableIds = (data ?? []).map((row) => String(row.table_id));
    }
    if (tableIds.length === 0) return [];
    return list({ filters: [["in", "id", tableIds], ...filters], orderBy, ascending: false });
  }

  async function create(
    fields: Omit<TTable, keyof SeatedTable> & { hostId: string },
    id: string = randomUUID(),
  ): Promise<TTable> {
    const supabase = adminClient();
    if (!supabase) {
      memory.players.set(id, []);
      return saveInMemory({
        id,
        status: "waiting",
        version: 1,
        winnerId: null,
        createdAt: new Date().toISOString(),
        startedAt: null,
        settledAt: null,
        ...fields,
      } as TTable);
    }
    const { data, error } = await supabase
      .from(config.tables)
      .insert({ ...toRow(fields), id, status: "waiting", version: 1 })
      .select(columns)
      .single();
    if (error) throw new Error(`Could not open a ${noun}: ${error.message}`);
    return readTable(data);
  }

  /** Takes the lowest open seat, which is not the player count: an earlier leave can have left a gap. */
  async function claimSeat(
    tableId: string,
    playerId: string,
    fields: Omit<TPlayer, keyof SeatedPlayer>,
  ): Promise<{ seat: TPlayer["seat"]; seatedCount: number; hostId: string }> {
    const supabase = adminClient();
    if (!supabase) {
      const table = memory.tables.get(tableId);
      if (!table) throw new TableNotJoinable("No such table.");
      if (table.status !== "waiting") throw new TableNotJoinable("That table is no longer taking players.");
      const refusal = config.refuseSeat?.(table, playerId);
      if (refusal) throw new TableNotJoinable(refusal);
      const players = playersInMemory(tableId);
      if (players.some((player) => player.playerId === playerId)) throw new TableNotJoinable(config.alreadySeated);
      if (players.length >= config.capacity) throw new TableNotJoinable("That table is full.");
      let seat = 0;
      while (players.some((player) => player.seat === seat)) seat += 1;
      memory.players.set(tableId, [
        ...players,
        { seat, playerId, joinedAt: new Date().toISOString(), ...fields } as unknown as TPlayer,
      ]);
      return { seat, seatedCount: players.length + 1, hostId: table.hostId };
    }

    const args = Object.fromEntries(Object.entries(toRow(fields)).map(([column, value]) => [`p_${column}`, value]));
    const { data, error } = await supabase
      .rpc(config.rpc.claim, { p_table_id: tableId, p_player_id: playerId, ...args })
      .single();
    if (error) {
      if (error.code === "23505") throw new TableNotJoinable(config.alreadySeated);
      // P0001 is the RPC's own refusal and P0002 its "no such table".
      if (error.code === "P0001" || error.code === "P0002") throw new TableNotJoinable(error.message);
      throw new Error(`Could not join that ${noun}: ${error.message}`);
    }
    const result = data as { seat: number; seated_count: number; host_id: string };
    return { seat: result.seat, seatedCount: result.seated_count, hostId: result.host_id };
  }

  /** Gives up a seat before the game starts. Returns the seat that was left, or null when there was none to leave. */
  async function leave(tableId: string, playerId: string): Promise<TPlayer | null> {
    const supabase = adminClient();
    if (!supabase) {
      const table = memory.tables.get(tableId);
      if (!table || table.status !== "waiting") return null;
      const players = playersInMemory(tableId);
      const left = players.find((player) => player.playerId === playerId);
      if (!left) return null;
      const remaining = players.filter((player) => player !== left);
      memory.players.set(tableId, remaining);
      if (remaining.length === 0) saveInMemory({ ...table, status: "cancelled" });
      else if (table.hostId === playerId) saveInMemory({ ...table, hostId: remaining[0].playerId });
      return left;
    }
    const { data, error } = await supabase
      .rpc(config.rpc.leave, { p_table_id: tableId, p_player_id: playerId })
      .maybeSingle();
    if (error) throw new Error(`Could not leave that ${noun}: ${error.message}`);
    // A null composite can come back as a row of nulls rather than null.
    return (data as Row | null)?.player_id ? readPlayer(data) : null;
  }

  async function cancelEmpty(tableId: string, hostId: string): Promise<boolean> {
    const supabase = adminClient();
    if (!supabase) {
      const table = memory.tables.get(tableId);
      if (!table || table.status !== "waiting" || table.hostId !== hostId) return false;
      if (playersInMemory(tableId).length > 0) return false;
      memory.players.delete(tableId);
      return memory.tables.delete(tableId);
    }
    const { data, error } = await supabase
      .rpc(config.rpc.cancelEmpty, { p_table_id: tableId, p_host_id: hostId })
      .maybeSingle();
    if (error) throw new Error(`Could not clean up that ${noun}: ${error.message}`);
    return Boolean(data);
  }

  /**
   * One guarded write to a table, bumping its version. `inMemory` must refuse (null) exactly where the RPC does.
   */
  async function transition(
    action: string,
    tableId: string,
    rpc: { name: string; args: Row },
    inMemory: (table: TTable, players: TPlayer[]) => Partial<TTable> | null,
  ): Promise<TTable | null> {
    const supabase = adminClient();
    if (!supabase) {
      const table = memory.tables.get(tableId);
      const patch = table ? inMemory(table, playersInMemory(tableId)) : null;
      return table && patch ? saveInMemory({ ...table, version: table.version + 1, ...patch }) : null;
    }
    const { data, error } = await supabase.rpc(rpc.name, { p_table_id: tableId, ...rpc.args }).maybeSingle();
    if (error) {
      if (error.code === "P0001" || error.code === "P0002") return null;
      throw new Error(`Could not ${action} that ${noun}: ${error.message}`);
    }
    // A null composite can come back as a row of nulls rather than null.
    return (data as Row | null)?.id ? readTable(data) : null;
  }

  /** Writes to an active table only if nobody has since `current` was read. */
  async function updateActive(action: string, current: TTable, patch: Partial<TTable>): Promise<TTable | null> {
    const next = { ...patch, version: current.version + 1 };
    const supabase = adminClient();
    if (!supabase) {
      const table = memory.tables.get(current.id);
      if (!table || table.status !== "active" || table.version !== current.version) return null;
      return saveInMemory({ ...table, ...next });
    }
    const { data, error } = await supabase
      .from(config.tables)
      .update(toRow(next))
      .eq("id", current.id)
      .eq("version", current.version)
      .eq("status", "active")
      .select(columns)
      .maybeSingle();
    if (error) throw new Error(`Could not ${action} that ${noun}: ${error.message}`);
    return data ? readTable(data) : null;
  }

  function resetForTest(): void {
    memory.tables.clear();
    memory.players.clear();
  }

  return {
    list, findOne, getById, getPlayers, countPlayers, listFor,
    create, claimSeat, leave, cancelEmpty, transition, updateActive, resetForTest,
  };
}
