import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARENA, ENEMIES, WEAPONS } from "./content";
import { ARM_ART, armsAt, COLUMNS, FRAME, frameFor, facingFor, GUN_ART, GUN_FORESHORTEN, gunHidden, gunPointAt, gunProjection, handAt, holdAt, LOOKS, MAX_STRETCH, muzzleAt, PEOPLE_SCALE, SHEETS, sheetFor, solveArm, STRIDE_PER_FRAME, WALK_FRAMES } from "./people";
import { holdPose } from "./hold";
import { readPng } from "./png-size";

describe("facing", () => {
  it("faces the nearest of the four ways", () => {
    expect(facingFor(0)).toBe("right");
    expect(facingFor(Math.PI / 2)).toBe("down");
    expect(facingFor(Math.PI)).toBe("left");
    expect(facingFor(-Math.PI / 2)).toBe("up");
    expect(facingFor(0.7)).toBe("right");
    expect(facingFor(0.9)).toBe("down");
    expect(facingFor(-2.6)).toBe("left");
  });
});

describe("walk frames", () => {
  it("stands on column 0 and walks columns 1 to 8, a step per stride", () => {
    expect(frameFor("down", 123, false)).toBe(2 * COLUMNS);
    expect(frameFor("up", 0, true)).toBe(1);
    expect(frameFor("right", STRIDE_PER_FRAME, true)).toBe(3 * COLUMNS + 2);
    const seen = new Set<number>();
    for (let walked = 0; walked < STRIDE_PER_FRAME * WALK_FRAMES; walked += 1) seen.add(frameFor("left", walked, true));
    expect(seen.size).toBe(WALK_FRAMES);
    expect(frameFor("left", STRIDE_PER_FRAME * WALK_FRAMES, true)).toBe(frameFor("left", 0, true));
  });
});

describe("the gun in hand", () => {
  it("reaches out along the aim, further sideways than up and down", () => {
    expect(handAt(0).x).toBeGreaterThan(8);
    expect(handAt(Math.PI).x).toBeLessThan(-8);
    expect(Math.abs(handAt(Math.PI / 2).y - handAt(0).y)).toBeLessThan(Math.abs(handAt(0).x));
  });

  it("holds it in a different hand place for each way the survivor faces, always inside the frame", () => {
    for (const aim of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const hand = handAt(aim);
      expect(Math.abs(hand.x)).toBeLessThan(FRAME);
      expect(Math.abs(hand.y)).toBeLessThan(FRAME);
    }
    expect(handAt(0).x).toBeGreaterThan(handAt(Math.PI).x);
  });

  it("lets the shot leave past the hand, along the aim", () => {
    const body = { x: 100, y: 100 };
    for (const id of Object.keys(GUN_ART)) {
      const tip = muzzleAt(body, 0, id);
      expect(tip.x, id).toBeGreaterThan(body.x + handAt(0).x);
    }
  });
});

describe("the gun seen from above", () => {
  it("is drawn at full length sideways and shorter toward or away from the camera", () => {
    expect(gunProjection(0).length).toBeCloseTo(1, 5);
    expect(gunProjection(Math.PI).length).toBeCloseTo(1, 5);
    expect(gunProjection(Math.PI / 2).length).toBeCloseTo(GUN_FORESHORTEN, 5);
    expect(gunProjection(-Math.PI / 2).length).toBeCloseTo(GUN_FORESHORTEN, 5);
  });

  it("keeps the angle on screen between the aim and the sideways direction", () => {
    expect(gunProjection(0).angle).toBeCloseTo(0, 5);
    const angle = gunProjection(Math.PI / 4).angle;
    expect(angle).toBeGreaterThan(0);
    expect(angle).toBeLessThan(Math.PI / 4);
  });

  it("puts the muzzle nearer the hand when aimed down the screen than across it", () => {
    for (const id of Object.keys(GUN_ART)) {
      const across = gunPointAt({ x: 0, y: 0 }, 0, false, id, GUN_ART[id].muzzle);
      const down = gunPointAt({ x: 0, y: 0 }, Math.PI / 2, false, id, GUN_ART[id].muzzle);
      expect(Math.hypot(down.x, down.y), id).toBeLessThan(Math.hypot(across.x, across.y));
    }
  });
});

describe("the arms", () => {
  const length = (from: { x: number; y: number }, to: { x: number; y: number }) => Math.hypot(to.x - from.x, to.y - from.y);
  const upper = ARM_ART.upper * PEOPLE_SCALE;
  const fore = ARM_ART.fore * PEOPLE_SCALE;

  it("bends at the elbow so the hand is exactly where it is asked to be", () => {
    const arm = solveArm({ x: 0, y: 0 }, { x: 10, y: 6 }, 1);
    expect(length(arm.shoulder, arm.elbow)).toBeCloseTo(upper, 5);
    expect(length(arm.elbow, arm.hand)).toBeCloseTo(fore, 5);
    expect(arm.hand).toEqual({ x: 10, y: 6 });
    expect(arm.stretch).toBe(1);
  });

  it("puts the elbow on the side the bend asks for", () => {
    const down = solveArm({ x: 0, y: 0 }, { x: 12, y: 0 }, 1);
    const up = solveArm({ x: 0, y: 0 }, { x: 12, y: 0 }, -1);
    expect(down.elbow.y).toBeGreaterThan(0);
    expect(up.elbow.y).toBeLessThan(0);
  });

  it("shows less of an arm that points at the camera", () => {
    const full = solveArm({ x: 0, y: 0 }, { x: 8, y: 6 }, 1);
    const short = solveArm({ x: 0, y: 0 }, { x: 8, y: 6 }, 1, 0.5);
    expect(short.reach).toBeCloseTo(full.reach / 2, 5);
    expect(short.scale).toBe(0.5);
    expect(armsAt(Math.PI / 2, handAt(Math.PI / 2), handAt(Math.PI / 2)).rear.scale).toBeLessThan(1);
    expect(armsAt(0, handAt(0), handAt(0)).rear.scale).toBe(1);
  });

  it("stretches rather than letting go when the hand is out of reach", () => {
    const arm = solveArm({ x: 0, y: 0 }, { x: 40, y: 0 }, 1);
    expect(arm.stretch).toBeGreaterThan(1);
    expect(length(arm.shoulder, arm.elbow) + length(arm.elbow, arm.hand)).toBeCloseTo(40, 5);
  });

  it("keeps both hands on every gun at every aim, with neither arm overstretched much", () => {
    for (const id of Object.keys(GUN_ART)) {
      for (let aim = -Math.PI; aim < Math.PI; aim += Math.PI / 12) {
        const rear = handAt(aim);
        const rotation = aim;
        const front = gunPointAt(rear, rotation, Math.cos(aim) < 0, id, GUN_ART[id].fore);
        const arms = armsAt(aim, rear, front);
        // Facing away the hands are out of sight behind the head, so they only have to look right, not meet the gun.
        if (gunHidden(aim)) continue;
        expect(arms.rear.hand, id).toEqual(rear);
        expect(arms.front.hand, id).toEqual(front);
        expect(arms.rear.stretch, `${id} rear at ${aim}`).toBeLessThan(1.2);
        expect(arms.front.stretch, `${id} front at ${aim}`).toBeLessThan(1.3);
      }
    }
  });

  it("never stretches an arm past the limit in any hold pose, at any aim, with any gun", () => {
    for (const id of Object.keys(GUN_ART)) {
      const poses = [];
      for (let t = 0; t < 1; t += 0.02) poses.push({ sinceShot: t, reloadLeft: 0, sinceSwap: 9 });
      for (let progress = 0; progress <= 1; progress += 0.05) poses.push({ sinceShot: 9, reloadLeft: 1.6 * (1 - progress), sinceSwap: 9 });
      for (let t = 0; t < 0.3; t += 0.02) poses.push({ sinceShot: 9, reloadLeft: 0, sinceSwap: t });
      for (let degrees = 0; degrees < 360; degrees += 5) {
        const aim = (degrees * Math.PI) / 180;
        for (const knife of [false, true]) {
          for (const state of poses) {
            const { arms } = holdAt(aim, id, holdPose({ weaponId: id, reloadDuration: 1.6, ...state }), knife);
            if (arms.allBehind) continue;
            for (const arm of [arms.rear, arms.front]) {
              expect(length(arm.shoulder, arm.hand), `${id} ${degrees} deg ${JSON.stringify(state)}`).toBeLessThanOrEqual(arm.reach * MAX_STRETCH + 1e-6);
            }
          }
        }
      }
    }
  });

  it("holds the gun by the hand on the grip when nothing is moving", () => {
    const rest = { back: 0, drop: 0, raise: 0 };
    for (const id of Object.keys(GUN_ART)) {
      for (const aim of [0, Math.PI / 2, Math.PI]) {
        const hold = holdAt(aim, id, rest);
        expect(hold.hand, id).toEqual(handAt(aim));
        expect(hold.rotation).toBe(aim);
      }
    }
  });

  it("hides the far arm behind the body only when seen from the side", () => {
    const hand = handAt(0);
    expect(armsAt(0, hand, hand).frontBehind).toBe(true);
    expect(armsAt(Math.PI, handAt(Math.PI), handAt(Math.PI)).frontBehind).toBe(true);
    expect(armsAt(Math.PI / 2, handAt(Math.PI / 2), handAt(Math.PI / 2)).frontBehind).toBe(false);
    expect(armsAt(-Math.PI / 2, handAt(-Math.PI / 2), handAt(-Math.PI / 2)).frontBehind).toBe(false);
  });

  it("hides the whole gun and both arms behind the body only when facing away", () => {
    expect(gunHidden(-Math.PI / 2)).toBe(true);
    for (const aim of [0, Math.PI / 2, Math.PI]) expect(gunHidden(aim)).toBe(false);
    expect(armsAt(-Math.PI / 2, handAt(-Math.PI / 2), handAt(-Math.PI / 2)).allBehind).toBe(true);
  });

  it("lets the elbows stick out a little at the sides of the head when facing away", () => {
    const arms = armsAt(-Math.PI / 2, handAt(-Math.PI / 2), handAt(-Math.PI / 2));
    expect(arms.rear.elbow.x).toBeLessThan(arms.rear.shoulder.x);
    expect(arms.front.elbow.x).toBeGreaterThan(arms.front.shoulder.x);
  });

  it("holds the gun out past the head when facing away, so the muzzle clears the hat", () => {
    const top = (12 - 64 * 0.62) * PEOPLE_SCALE;
    for (const id of Object.keys(GUN_ART)) {
      if (id === "pistol") continue;
      expect(muzzleAt({ x: 0, y: 0 }, -Math.PI / 2, id).y, id).toBeLessThan(top);
    }
  });
});

describe("the art on disk", () => {
  it("has a sheet of nine by four frames for every look", () => {
    for (const name of SHEETS) {
      const path = `public/stackstrike/art/people/${name}.png`;
      expect(existsSync(path), name).toBe(true);
      expect(readPng(path)).toEqual({ width: FRAME * COLUMNS, height: FRAME * 4 });
    }
  });

  it("dresses every kind of zombie, and gives each a sheet by its id", () => {
    for (const id of Object.keys(ENEMIES)) {
      expect(LOOKS[id], id).toBeDefined();
      for (let n = 0; n < 9; n += 1) expect(LOOKS[id].sheets).toContain(sheetFor(id, n));
    }
  });

  it("has a gun picture for every weapon, the size and grip the code expects", () => {
    const manifest = JSON.parse(readFileSync("public/stackstrike/art/guns.json", "utf8")) as typeof GUN_ART;
    for (const id of Object.keys(WEAPONS)) {
      expect(existsSync(`public/stackstrike/art/gun-${id}.png`), id).toBe(true);
      expect(GUN_ART[id], id).toEqual(manifest[id]);
      expect(readPng(`public/stackstrike/art/gun-${id}.png`), id).toEqual({ width: GUN_ART[id].w, height: GUN_ART[id].h });
    }
  });

  it("has the three pieces of an arm, the sizes the scene hangs them by", () => {
    expect(readPng("public/stackstrike/art/arm-upper.png")).toEqual({ width: 6, height: 10 });
    expect(readPng("public/stackstrike/art/arm-fore.png")).toEqual({ width: 6, height: 6 });
    expect(readPng("public/stackstrike/art/arm-fist.png")).toEqual({ width: 6, height: 5 });
  });

  it("has every picture the map is dressed with", () => {
    for (const art of new Set(ARENA.props.map((prop) => prop.art))) expect(existsSync(`public/stackstrike/art/world/${art}.png`), art).toBe(true);
    for (const name of ["grass", "mud-0", "mud-1", "mud-2", "fence", "post"]) expect(existsSync(`public/stackstrike/art/world/${name}.png`), name).toBe(true);
  });
});
