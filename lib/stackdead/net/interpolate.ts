import type { SimState, Vec } from "../types";

/** Something that moved further than this between pictures was moved by the game (a portal, a respawn), not walked. */
const JUMP = 160;

function between(from: Vec | undefined, to: Vec, t: number): Vec {
  if (!from || Math.hypot(to.x - from.x, to.y - from.y) > JUMP) return to;
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

export function blendStates(a: SimState, b: SimState, t: number): SimState {
  const k = Math.max(0, Math.min(1, t));
  const before = {
    players: new Map(a.players.map((p) => [p.id, p])),
    enemies: new Map(a.enemies.map((e) => [e.id, e])),
    projectiles: new Map(a.projectiles.map((p) => [p.id, p])),
    grenades: new Map(a.grenades.map((g) => [g.id, g])),
  };
  return {
    ...b,
    events: [],
    players: b.players.map((p) => ({ ...p, pos: between(before.players.get(p.id)?.pos, p.pos, k) })),
    enemies: b.enemies.map((e) => ({ ...e, pos: between(before.enemies.get(e.id)?.pos, e.pos, k) })),
    projectiles: b.projectiles.map((p) => ({ ...p, pos: between(before.projectiles.get(p.id)?.pos, p.pos, k) })),
    grenades: b.grenades.map((g) => ({ ...g, pos: between(before.grenades.get(g.id)?.pos, g.pos, k) })),
  };
}
