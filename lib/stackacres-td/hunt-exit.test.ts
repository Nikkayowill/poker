import { describe, expect, it, vi } from "vitest";
import { HuntAimScene, type HuntAimOptions } from "@/components/arcade/stackacres-td/hunt-aim-scene";
import { resolveArrows, type Arrow } from "@/lib/stackacres/hunt-shot";

// Exercise the real trigger, flight, second chance and result callbacks without a canvas.
vi.mock("phaser4", () => ({ Scene: class {} }));

function clearing(practice = false, weapon: HuntAimOptions["weapon"] = "bow") {
  const options: HuntAimOptions = {
    species: "deer", weapon, stalk: 60, level: 0, assist: false, seed: 42,
    hour: 9, raining: false, dpr: 1, reducedMotion: false, practice,
  };
  const onResult = vi.fn();
  const onCall = vi.fn();
  const onBack = vi.fn();
  const scene = new HuntAimScene(options, { onResult, onCall, onBack });
  Object.assign(scene, { drawAll: vi.fn(), throwUp: vi.fn(), aim: { x: 0, y: 180 } });
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) scene.update(0, 100);
  };
  tick(5);
  scene.hold();
  tick(7);
  return { scene, tick, onResult, onCall, onBack, options };
}

describe("leaving a hunt", () => {
  it.each([0, 16])("settles a released arrow once when leaving %i frames after release", (frames) => {
    const { scene, tick, onResult, options } = clearing();
    scene.release();
    tick(frames);
    expect(onResult).not.toHaveBeenCalled();
    expect(scene.finishOnExit()).toBe(true);
    expect(scene.finishOnExit()).toBe(true);
    expect(onResult).toHaveBeenCalledTimes(1);
    const arrows: Arrow[] = [{ pressMs: 500, releaseMs: 1_200, x: 0, y: 180 }];
    expect(onResult).toHaveBeenCalledWith(arrows, resolveArrows(options, arrows));
  });

  it("settles immediately when the first arrow arrives too late, without a second chance", () => {
    const { scene, tick, onResult } = clearing();
    tick(287);
    scene.release();
    tick(7);
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult.mock.calls[0][1]).toMatchObject({ zone: "miss", miss: "late" });
    expect(scene.finishOnExit()).toBe(true);
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it("leaves a held draw and free practice without submitting anything", () => {
    const held = clearing();
    const practice = clearing(true);
    practice.scene.release();
    for (const { scene, onResult } of [held, practice]) {
      expect(scene.finishOnExit()).toBe(false);
      expect(onResult).not.toHaveBeenCalled();
    }
  });

  it("keeps the rifle shot in flight, but raising the scope alone spends no shot", () => {
    const { scene, onResult, options } = clearing(false, "rifle");
    expect(scene.finishOnExit()).toBe(false);
    // With drawing stubbed out, put the scope fully up and skip the camera kick.
    Object.assign(scene, { eye: 1, recoil: vi.fn() });
    scene.hold();
    expect(scene.finishOnExit()).toBe(true);
    const arrows = [{ pressMs: 1_200, releaseMs: 1_200, x: 0, y: 180 }];
    expect(onResult).toHaveBeenCalledWith(arrows, resolveArrows(options, arrows));
  });

  it.each([0, 8])("submits both shots exactly once when leaving %i frames after the second", (frames) => {
    const { scene, tick, onResult } = clearing();
    scene.release();
    tick(16);
    scene.hold();
    tick(7);
    scene.release();
    tick(frames);
    expect(onResult).toHaveBeenCalledTimes(frames === 0 ? 0 : 1);
    expect(scene.finishOnExit()).toBe(true);
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult.mock.calls[0][0]).toHaveLength(2);
  });
});

it("accepts a draw begun right away and still requires the whole draw and reload", () => {
  const { scene, tick, options, onResult } = clearing();
  scene.letDown(-1);
  Object.assign(scene, { clock: 0 });
  scene.hold();
  tick(6);
  scene.release();
  tick(5);
  scene.hold();
  tick(6);
  scene.release();
  scene.finishOnExit();
  const arrows = [{ x: 0, y: 180, pressMs: 0, releaseMs: 600 }];
  expect(onResult).toHaveBeenCalledWith(arrows, resolveArrows(options, arrows));
});

describe("the Call button", () => {
  function withButtons(weapon: HuntAimOptions["weapon"]) {
    const test = clearing(false, weapon);
    Object.assign(test.scene, {
      lowerButton: { x: 500, y: 125, r: 24 }, callButton: { x: 66, y: 140, r: 28 },
      eye: 1, recoil: vi.fn(),
    });
    return test;
  }

  it.each(["bow", "rifle"] as const)("uses one whistle without disturbing the %s", (weapon) => {
    const { scene, tick, onCall, onResult, options } = withButtons(weapon);
    for (let i = 0; i < 2; i++) {
      scene.press(66, 140, false, 8);
      scene.release(8);
      tick(2);
    }
    expect(onCall).toHaveBeenCalledOnce();
    expect(scene.finishOnExit()).toBe(false);
    if (weapon === "bow") scene.release();
    else scene.hold();
    tick(15);
    scene.hold();
    tick(7);
    if (weapon === "bow") scene.release();
    expect(scene.finishOnExit()).toBe(true);
    const arrows: Arrow[] = onResult.mock.calls[0][0];
    expect(arrows).toHaveLength(2);
    expect(arrows[0]).toMatchObject({ callMs: 1_200, releaseMs: 1_600 });
    expect(arrows[1].callMs).toBeUndefined();
    expect(onResult).toHaveBeenCalledWith(arrows, resolveArrows(options, arrows));
  });

  it("lets the animal leave without spending an arrow or restarting the stalk", () => {
    const { scene, tick, onBack, onResult } = withButtons("bow");
    scene.press(66, 140, false, 8);
    scene.letDown(-1);
    scene.press(500, 125, true, 9, 2);
    expect(onBack).not.toHaveBeenCalled();
    tick(32);
    expect(onResult).toHaveBeenCalledWith([], expect.objectContaining({ zone: "miss" }));
    expect(scene.finishOnExit()).toBe(false);
  });
});
