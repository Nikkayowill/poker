import { describe, expect, it } from "vitest";
import { seededRandom } from "./random";
import {
  ALERT_MAX,
  abandonStalk,
  CLOSE_ZONE,
  CLOSE_ZONE_WARINESS,
  beginAim,
  createHuntProximityState,
  finishAim,
  inFocusRange,
  quarryProfile,
  noticeRadius,
  stepHuntProximity,
  type HuntProximityState,
} from "./hunt-proximity";
import type { WorldPoint } from "./world";

const FRAME_MS = 16;
const ORIGIN: WorldPoint = { x: 0, y: 0 };

function stalk(
  state: HuntProximityState,
  walkTo: (state: HuntProximityState) => WorldPoint,
  random: () => number,
  frames = 4_000,
): HuntProximityState {
  let current = state;
  for (let i = 0; i < frames && current.phase === "stalking"; i += 1) {
    current = stepHuntProximity(current, FRAME_MS, walkTo(current), random);
  }
  return current;
}

function resting(at: WorldPoint): HuntProximityState {
  return {
    ...createHuntProximityState("deer", "bow", ORIGIN, seededRandom(4)),
    quarry: at,
    quarryTarget: at,
    quarryMode: "resting",
    restMs: 5_000,
  };
}

describe("stepHuntProximity", () => {
  it("moves to inRange once the player closes within focusRadius of a stationary quarry", () => {
    const state = resting({ x: 20, y: 0 });
    const stepped = stepHuntProximity(state, FRAME_MS, { x: 0, y: 0 }, seededRandom(5));
    expect(inFocusRange(stepped)).toBe(true);
    expect(stepped.phase).toBe("inRange");
  });

  it("never adds alert on top of the base clock while the quarry is moving (green light)", () => {
    const moving: HuntProximityState = {
      ...createHuntProximityState("boar", "bow", ORIGIN, seededRandom(3)),
      quarry: { x: 200, y: 0 },
      quarryTarget: { x: 500, y: 0 },
      quarryMode: "moving",
    };
    const random = seededRandom(3);
    let current = moving;
    let previousAlert = current.alertMeter;
    const baselinePerFrame = quarryProfile("boar").warinessPerSec * ALERT_MAX * (FRAME_MS / 1000);
    for (let i = 0; i < 30 && current.quarryMode === "moving"; i += 1) {
      current = stepHuntProximity(current, FRAME_MS, { x: i * 5, y: 0 }, random);
      expect(current.alertMeter - previousAlert).toBeLessThanOrEqual(baselinePerFrame + 1e-6);
      previousAlert = current.alertMeter;
    }
  });

  it("builds alert faster from a fast approach on a resting, watching quarry than a slow one (red light)", () => {
    const at: WorldPoint = { x: 60, y: 0 };
    const patient = stalk(resting(at), () => ({ x: 40, y: 0 }), seededRandom(5), 60);
    const rushed = stalk(resting(at), () => ({ x: 55, y: 0 }), seededRandom(5), 60);
    expect(rushed.alertMeter).toBeGreaterThan(patient.alertMeter);
  });

  it("fills the meter faster inside the close zone", () => {
    const far = stepHuntProximity(resting({ x: CLOSE_ZONE + 20, y: 0 }), FRAME_MS, ORIGIN, seededRandom(9));
    const near = stepHuntProximity(resting({ x: CLOSE_ZONE - 10, y: 0 }), FRAME_MS, ORIGIN, seededRandom(9));
    expect(near.alertMeter / far.alertMeter).toBeCloseTo(CLOSE_ZONE_WARINESS, 5);
  });

  it("lets a skilled hunter stay quiet: a smaller notice radius and a slower meter", () => {
    expect(noticeRadius(10)).toBeLessThan(noticeRadius(0));
    const at: WorldPoint = { x: 80, y: 0 };
    const novice = stepHuntProximity(resting(at), FRAME_MS, ORIGIN, seededRandom(9));
    const expert = stepHuntProximity(
      { ...resting(at), level: 10 },
      FRAME_MS,
      ORIGIN,
      seededRandom(9),
    );
    expect(expert.alertMeter).toBeLessThan(novice.alertMeter);
  });

  it("freezes the whole stalk while the ring is up", () => {
    const aiming: HuntProximityState = { ...resting({ x: 10, y: 0 }), phase: "aiming" };
    expect(stepHuntProximity(aiming, FRAME_MS, { x: 90, y: 90 }, seededRandom(1))).toBe(aiming);
  });
});

describe("beginAim and finishAim", () => {
  it("is a no-op while only stalking, so a tap too early costs nothing", () => {
    const state = createHuntProximityState("rabbit", "bow", ORIGIN, seededRandom(1));
    expect(beginAim(state)).toBe(state);
  });

  it("refuses once alert has already filled, even if inRange lingers", () => {
    const state: HuntProximityState = { ...resting({ x: 10, y: 0 }), phase: "inRange", alertMeter: ALERT_MAX };
    expect(beginAim(state)).toBe(state);
  });

  it("bags on a clean release and spooks on any other", () => {
    const aiming: HuntProximityState = { ...resting({ x: 10, y: 0 }), phase: "aiming" };
    expect(finishAim(aiming, true).phase).toBe("bagged");
    const spooked = finishAim(aiming, false);
    expect(spooked.phase).toBe("fled");
    expect(spooked.alertMeter).toBe(ALERT_MAX);
  });

  it("only settles a ring that is actually up", () => {
    const stalking = createHuntProximityState("rabbit", "bow", ORIGIN, seededRandom(1));
    expect(finishAim(stalking, true)).toBe(stalking);
  });
});

describe("abandonStalk", () => {
  it("does not disturb an already-resolved stalk", () => {
    const bagged: HuntProximityState = {
      ...createHuntProximityState("rabbit", "bow", ORIGIN, seededRandom(1)),
      phase: "bagged",
    };
    expect(abandonStalk(bagged)).toBe(bagged);
  });
});

