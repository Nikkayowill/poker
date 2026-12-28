import { PERKS } from "./content";
import { accuracy, enemyDef, type Interaction } from "./sim";
import type { EnemyState, PlayerState, SimState } from "./types";

/** The words the HUD shows, kept apart from where and how it draws them. */

/** The boss on the field, if one is up and about. Its health bar and the quest line both hang on it. */
export function awakeBoss(sim: SimState): EnemyState | undefined {
  if (sim.status !== "playing") return undefined;
  return sim.enemies.find((enemy) => enemyDef(enemy.defId).boss && enemy.act?.mode !== "dormant");
}

/** The easter egg's next step, or how far along the fuse hunt is. */
function questLine(sim: SimState): string | null {
  const { egg, arena } = sim;
  if (egg.stage === "lockdown") return `LOCKDOWN ${Math.ceil(egg.left)}s`;
  if (egg.stage === "boss") {
    const sleeping = sim.enemies.some((enemy) => enemy.guard === undefined && enemy.act?.mode === "dormant");
    if (sleeping) return "THE FOREMAN WAITS IN THE EAST YARD";
    return awakeBoss(sim) ? null : "SOMETHING IS COMING";
  }
  if (egg.stage === "done" && arena.egg?.exit) return "THE BUS IS RUNNING";
  if (egg.stage !== "hunting" || egg.fuses.length === 0) return null;
  const total = arena.egg?.fuses.length ?? 0;
  return egg.fuses.length >= total ? "ALL FUSES FOUND: START THE GENERATOR" : `FUSES ${egg.fuses.length}/${total}`;
}

/** The line under the gun: timed power-ups, the quest, notes and perks. */
export function statusParts(sim: SimState, player: PlayerState): string[] {
  const parts: string[] = [];
  if (sim.instaLeft > 0) parts.push(`INSTA-KILL ${Math.ceil(sim.instaLeft)}s`);
  if (sim.doubleLeft > 0) parts.push(`DOUBLE POINTS ${Math.ceil(sim.doubleLeft)}s`);
  const quest = questLine(sim);
  if (quest) parts.push(quest);
  if (sim.logs.length > 0) parts.push(`NOTES ${sim.logs.length}/${sim.arena.logs?.length ?? 0}`);
  if (player.perks.length > 0) parts.push(player.perks.map((id) => PERKS[id].name.toUpperCase()).join(" · "));
  return parts;
}

/** What the prompt at the foot of the screen says about the thing a player is standing at. */
export function promptLabel(near: Interaction, touch: boolean): string {
  if (near.kind === "repair" || near.kind === "revive") return `HOLD ${touch ? "USE" : "E"} TO ${near.kind === "repair" ? "REBUILD" : "REVIVE"}`;
  return `${touch ? "TAP USE" : "PRESS E"} · ${near.label.toUpperCase()}${near.cost > 0 ? `  ${near.cost}` : ""}`;
}

const MEDALS_SHOWN = 3;

export interface RunEnd {
  newBest: boolean;
  newBestScore: boolean;
  medals: readonly string[];
  bestWave: number;
  bestScore: number;
  /** In a party only the host can start again. */
  party: boolean;
  touch: boolean;
}

/** The card shown once a run is over. */
export function runSummary(sim: SimState, end: RunEnd): { title: string; body: string } {
  const { number } = sim.wave;
  const record = end.newBest ? "NEW BEST ROUND!\n" : end.newBestScore ? "NEW BEST SCORE!\n" : "";
  const more = end.medals.length > MEDALS_SHOWN ? ` +${end.medals.length - MEDALS_SHOWN} more` : "";
  const medals = end.medals.length > 0 ? `Medals: ${end.medals.slice(0, MEDALS_SHOWN).join(", ")}${more}\n` : "";
  const again = end.party ? "Exit to leave the party" : `${end.touch ? "Tap" : "Press R or click"} to try again`;
  return {
    title: `YOU SURVIVED ${Math.max(0, number - 1)} ROUND${number === 2 ? "" : "S"}`,
    body: `${record}Round ${number}  ·  ${sim.score} pts  ·  ${sim.kills} down\n${Math.round(accuracy(sim) * 100)}% accuracy\n${medals}Best: round ${end.bestWave}  ·  ${end.bestScore} pts\n${again}`,
  };
}
