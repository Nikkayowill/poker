import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findPath, tileKey, type Point } from "@/lib/stackacres-td/movement";
import { areaMapOf, type AreaSpecForRoutines } from "@/lib/stackacres-td/npc-routine";
import { cropFieldObstaclePlacements } from "./crop-field-obstacles";
import {
  TUTORIAL_GATE_POINTS,
  TUTORIAL_START,
  TUTORIAL_STEPS,
  parseTutorial,
  serializeTutorial,
  tutorialArrived,
  tutorialFinished,
  tutorialLeadPoint,
  tutorialNext,
  tutorialNextHop,
  tutorialNote,
  tutorialScreen,
  tutorialSignalFor,
  type TutorialArea,
  type TutorialState,
} from "./tutorial";

const grids = new Map<string, ReturnType<typeof areaMapOf>["grid"]>();
function gridOf(area: string) {
  let grid = grids.get(area);
  if (!grid) {
    const spec = JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/area.json`, "utf8")) as AreaSpecForRoutines;
    grid = areaMapOf(spec).grid;
    // A new farm: the wild land still all overgrown.
    if (area === "homestead") for (const obstacle of cropFieldObstaclePlacements()) grid.blocked.add(tileKey(obstacle.tx, obstacle.ty));
    grids.set(area, grid);
  }
  return grid;
}
const openAt = (area: string, p: Point) => !gridOf(area).blocked.has(tileKey(Math.floor(p.x / 16), Math.floor(p.y / 16)));
const reachable = (area: string, from: Point, to: Point) => {
  const path = findPath(gridOf(area), from, to);
  const last = path[path.length - 1];
  return path.length > 0 && Math.hypot(last.x - to.x, last.y - to.y) <= 1;
};
/** Where the farmer comes in on each map, from area.json's own spawn. */
const ARRIVES: Record<string, Point> = { homestead: { x: 472, y: 408 }, empire: { x: 40, y: 240 }, city: { x: 1048, y: 392 } };

describe("Ray's walk-through script", () => {
  it("stands Ray on open ground he can walk to on every map", () => {
    for (const step of TUTORIAL_STEPS) {
      expect(openAt(step.area, step.stand), `${step.id} ${step.stand.x},${step.stand.y}`).toBe(true);
      expect(reachable(step.area, ARRIVES[step.area], step.stand), `${step.id} is reachable`).toBe(true);
    }
    for (const [area, gates] of Object.entries(TUTORIAL_GATE_POINTS)) {
      for (const [to, point] of Object.entries(gates)) {
        expect(openAt(area, point), `${area} gate to ${to}`).toBe(true);
        expect(reachable(area, ARRIVES[area], point), `${area} gate to ${to} is reachable`).toBe(true);
      }
    }
  });

  it("gives every step words, and a task only where Ray asks for something", () => {
    for (const step of TUTORIAL_STEPS) {
      expect(step.pages.length, step.id).toBeGreaterThan(0);
      expect(step.go.length, step.id).toBeGreaterThan(0);
      for (const page of step.pages) {
        expect(page.length, `${step.id} page is short enough to read at a glance`).toBeLessThan(200);
        expect(page, `${step.id} has no em-dash`).not.toMatch(/—/);
      }
    }
    expect(TUTORIAL_STEPS.filter((step) => step.task).map((step) => step.task?.signal)).toEqual([
      "dug",
      "planted",
      "watered",
      "sold",
    ]);
  });

  it("walks the loop in the order a player can do it", () => {
    expect(TUTORIAL_STEPS.map((step) => step.id)).toEqual([
      "welcome", "dig", "plant", "water", "well", "house", "farfield", "sell", "market", "done",
    ]);
    // Nothing is watered before it is planted, and the sale comes last because it is in town.
    const order = TUTORIAL_STEPS.map((step) => step.task?.signal).filter(Boolean);
    expect(order.indexOf("planted")).toBeLessThan(order.indexOf("watered"));
    expect(order.indexOf("watered")).toBeLessThan(order.indexOf("sold"));
  });
});

describe("where Ray waits while the player is elsewhere", () => {
  it("heads for the gate that leads toward the step", () => {
    expect(tutorialNextHop("homestead", "empire")).toBe("empire");
    expect(tutorialNextHop("empire", "city")).toBe("homestead");
    expect(tutorialNextHop("city", "empire")).toBe("homestead");
    expect(tutorialNextHop("farmhouse", "city")).toBeNull();
    const sell = TUTORIAL_STEPS.find((step) => step.id === "sell")!;
    expect(tutorialLeadPoint(sell, "city")).toEqual(sell.stand);
    expect(tutorialLeadPoint(sell, "homestead")).toEqual(TUTORIAL_GATE_POINTS.homestead.city);
    expect(tutorialLeadPoint(sell, "empire")).toEqual(TUTORIAL_GATE_POINTS.empire.homestead);
  });

  it("leaves him to his own day in a room off the route", () => {
    const field = TUTORIAL_STEPS.find((step) => step.id === "dig")!;
    expect(tutorialLeadPoint(field, "barn")).toBeNull();
    expect(tutorialLeadPoint(field, "farmhouse")).toBeNull();
    // Inside the Market he is not waiting; the step is outside its door.
    expect(tutorialLeadPoint(field, "grocery")).toBeNull();
  });

  it("can reach every step's map from every outdoor map on the route", () => {
    const areas: TutorialArea[] = ["homestead", "empire", "city"];
    for (const step of TUTORIAL_STEPS) {
      for (const area of areas) expect(tutorialLeadPoint(step, area), `${step.id} from ${area}`).not.toBeNull();
    }
  });
});

describe("the walk-through's state", () => {
  const to = (state: TutorialState, steps: number) => {
    let at = state;
    for (let i = 0; i < steps; i += 1) at = tutorialNext(at);
    return at;
  };

  it("starts waiting for the player to reach Ray", () => {
    expect(tutorialScreen(TUTORIAL_START)).toMatchObject({ kind: "task", line: "Walk over to Ray." });
  });

  it("holds on Ray's words until each page is clicked, then moves on", () => {
    let state = tutorialArrived(TUTORIAL_START);
    expect(tutorialScreen(state)).toMatchObject({ kind: "dialog", button: "Next", last: false });
    // A signal while he is talking does nothing: the words have to be read first.
    expect(tutorialNote(state, "dug")).toBe(state);
    state = tutorialNext(state);
    expect(tutorialScreen(state)).toMatchObject({ kind: "dialog", last: true, button: "Okay" });
    state = tutorialNext(state);
    expect(state).toEqual({ step: 1, phase: "arrive", page: 0 });
  });

  it("asks for the one thing and waits for exactly that", () => {
    let state: TutorialState = { step: 1, phase: "arrive", page: 0 };
    state = tutorialNext(tutorialNext(tutorialArrived(state)));
    expect(state).toMatchObject({ step: 1, phase: "do" });
    expect(tutorialScreen(state)).toMatchObject({ kind: "task", line: "Pick the Hoe, then tap bare grass to dig a bed." });
    expect(tutorialNote(state, "planted")).toBe(state);
    expect(tutorialNote(state, "watered")).toBe(state);
    expect(tutorialNote(state, "dug")).toEqual({ step: 2, phase: "arrive", page: 0 });
  });

  it("ignores an arrival or a click out of turn", () => {
    expect(tutorialNext(TUTORIAL_START)).toBe(TUTORIAL_START);
    const talking = tutorialArrived(TUTORIAL_START);
    expect(tutorialArrived(talking)).toBe(talking);
  });

  it("plays through to the end and then shows nothing", () => {
    let state: TutorialState = TUTORIAL_START;
    for (let guard = 0; guard < 200 && !tutorialFinished(state); guard += 1) {
      if (state.phase === "arrive") state = tutorialArrived(state);
      else if (state.phase === "talk") state = tutorialNext(state);
      else {
        const signal = TUTORIAL_STEPS[state.step].task!.signal;
        state = tutorialNote(state, signal);
      }
    }
    expect(tutorialFinished(state)).toBe(true);
    expect(tutorialScreen(state)).toBeNull();
    expect(to(state, 3)).toBe(state);
  });
});

describe("what the farm's actions mean to it", () => {
  it("maps the four things Ray asks for", () => {
    expect(tutorialSignalFor("place-soil-tile")).toBe("dug");
    expect(tutorialSignalFor("stock")).toBe("planted");
    expect(tutorialSignalFor("water")).toBe("watered");
    expect(tutorialSignalFor("sell")).toBe("sold");
    expect(tutorialSignalFor("buy-seed")).toBeNull();
  });
});

describe("remembering where they got to", () => {
  it("round-trips a state and refuses junk", () => {
    const state: TutorialState = { step: 4, phase: "do", page: 0 };
    expect(parseTutorial(serializeTutorial(state))).toEqual(state);
    expect(parseTutorial(null)).toBeNull();
    expect(parseTutorial("nope")).toBeNull();
    expect(parseTutorial('{"step":"2","phase":"do","page":0}')).toBeNull();
    expect(parseTutorial('{"step":2,"phase":"sideways","page":0}')).toBeNull();
  });

  it("reads a saved step past the end as finished, and keeps a page inside its step", () => {
    const finished = parseTutorial('{"step":99,"phase":"talk","page":3}');
    expect(finished && tutorialFinished(finished)).toBe(true);
    expect(parseTutorial('{"step":0,"phase":"talk","page":9}')).toEqual({ step: 0, phase: "talk", page: 1 });
  });
});
