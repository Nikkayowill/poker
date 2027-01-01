import { describe, expect, it } from "vitest";
import { WHEEL_REST, cameraEdge, clampCentre, ease, nearestWholeZoom, nudgeIntoView, outdoorZoom, pinchScaleStep, roomCentreY, roomZoom, steppedZoom, type WheelState, wheelZoomSteps } from "./camera";

const OLD_FIELDS = { w: 44 * 16, h: 40 * 16 };

describe("outdoorZoom", () => {
  it("backs desktop follow out half a step without changing touch or going below the map limit", () => {
    const range = { min: 1, max: 6 };
    expect(outdoorZoom(4, false, false, range)).toBe(3.5);
    expect(outdoorZoom(4, true, false, range)).toBe(2.5);
    expect(outdoorZoom(4, true, true, range)).toBe(4);
    expect(outdoorZoom(3, false, true, range)).toBe(3);
    expect(outdoorZoom(1, false, false, range)).toBe(1);
  });
});

describe("nearestWholeZoom", () => {
  const range = { min: 1, max: 7 };

  it("settles a pinch on the nearest whole step", () => {
    expect(nearestWholeZoom(3.4, range)).toBe(3);
    expect(nearestWholeZoom(3.6, range)).toBe(4);
  });
});

describe("clampCentre", () => {
  it("keeps the view inside the area", () => {
    const at = clampCentre({ x: 0, y: 0 }, 200, 100, OLD_FIELDS.w, OLD_FIELDS.h);
    expect(at).toEqual({ x: 100, y: 50 });
    const far = clampCentre({ x: 9999, y: 9999 }, 200, 100, OLD_FIELDS.w, OLD_FIELDS.h);
    expect(far).toEqual({ x: OLD_FIELDS.w - 100, y: OLD_FIELDS.h - 50 });
  });

  it("centres an axis the view is wider than, so it cannot pan", () => {
    const at = clampCentre({ x: 0, y: 300 }, 2000, 100, OLD_FIELDS.w, OLD_FIELDS.h);
    expect(at.x).toBe(OLD_FIELDS.w / 2);
    expect(at.y).toBe(300);
  });
});

describe("roomCentreY", () => {
  const topOnScreen = (y: number, viewH: number, mapH: number) => viewH / 2 - roomCentreY(y, viewH, mapH, 50);

  it("starts a room under the buttons when it nearly fills the screen", () => {
    expect(topOnScreen(20, 390, 352)).toBe(50);
    expect(topOnScreen(20, 420, 352)).toBe(50);
  });

  it("still scrolls to the bottom wall", () => {
    expect(topOnScreen(340, 390, 352)).toBe(38);
    expect(topOnScreen(340, 300, 352)).toBe(-52);
  });

  it("brings the front wall clear of the bar while arranging, and the back wall clear of the buttons", () => {
    const bottomOnScreen = (y: number) => 288 - roomCentreY(y, 390, 288, 52, 84) + 195;
    expect(bottomOnScreen(264)).toBe(390 - 84);
    expect(195 - roomCentreY(40, 390, 288, 52, 84)).toBe(52);
  });

  it("centres a room with space to spare", () => {
    expect(topOnScreen(20, 600, 352)).toBe(124);
  });
});

describe("ease", () => {
  it("moves toward the target and never past it", () => {
    expect(ease(0, 100, 0.25, 16)).toBeGreaterThan(0);
    expect(ease(0, 100, 0.25, 16)).toBeLessThan(100);
    expect(ease(100, 0, 0.25, 16)).toBeLessThan(100);
  });
});



it("fits the whole bakery on a landscape phone without dropping straight to 1x", () => {
  expect(roomZoom(812, 375, 320, 224, 3, 0.5)).toBe(1.5);
  expect(roomZoom(1120, 700, 320, 224, 3, 0.5)).toBe(3);
  expect(roomZoom(812, 375, 320, 224, 3)).toBe(1);
});

describe("roomZoom with a smallest readable zoom", () => {
  // A 720 by 352 restaurant on a 568 by 320 phone at two device pixels to one.
  it("holds a big room at a size the farmer can be seen at", () => {
    expect(roomZoom(1136, 640, 720, 352, 3)).toBe(1);
    expect(roomZoom(1136, 640, 720, 352, 3, 1, 2)).toBe(2);
  });

  it("leaves a room that already fits bigger than that alone", () => {
    expect(roomZoom(1688, 780, 320, 176, 3, 1, 2)).toBe(roomZoom(1688, 780, 320, 176, 3));
  });

  it("never zooms past the farm's own", () => {
    expect(roomZoom(1136, 640, 720, 352, 1, 1, 3)).toBe(1);
  });
});

describe("nudgeIntoView", () => {
  const clear = { left: 24, top: 52, right: 820, bottom: 306 };

  it("leaves the view alone when the spot already shows", () => {
    expect(nudgeIntoView({ left: 100, top: 100, right: 164, bottom: 180 }, clear)).toEqual({ x: 0, y: 0 });
  });

  it("moves only as far as it must, on each side", () => {
    expect(nudgeIntoView({ left: 100, top: 280, right: 164, bottom: 360 }, clear)).toEqual({ x: 0, y: 54 });
    expect(nudgeIntoView({ left: 0, top: 20, right: 64, bottom: 100 }, clear)).toEqual({ x: -24, y: -32 });
  });

  it("shows the top of something too tall to fit", () => {
    expect(nudgeIntoView({ left: 100, top: 90, right: 164, bottom: 400 }, clear)).toEqual({ x: 0, y: 38 });
  });
});

describe("mouse wheel zoom", () => {
  const turn = (state: WheelState, deltaY: number, at: number, more: { lines?: boolean; pinch?: boolean } = {}) =>
    wheelZoomSteps(state, { deltaY, at, lines: more.lines ?? false, pinch: more.pinch ?? false });

  it("steps in on a click up and out on a click down, every click", () => {
    const up = turn(WHEEL_REST, -100, 0);
    expect(up.steps).toBe(1);
    expect(turn(up.state, -100, 20).steps).toBe(1);
    expect(turn(WHEEL_REST, 100, 0).steps).toBe(-1);
    expect(turn(WHEEL_REST, 3, 0, { lines: true }).steps).toBe(-1);
    expect(turn(WHEEL_REST, -5000, 0).steps).toBe(1);
  });
  it("takes a whole trackpad swipe, coasting and all, as one step", () => {
    let state = WHEEL_REST;
    let steps = 0;
    for (let event = 0; event < 80; event += 1) {
      const result = turn(state, 12, event * 16);
      state = result.state;
      steps += result.steps;
    }
    expect(steps).toBe(-1);
    // After a pause the next swipe counts again, and so does turning back at once.
    expect(turn(state, 12, 80 * 16 + 400).steps).toBe(-1);
    expect(turn(state, -12, 80 * 16 + 16).steps).toBe(1);
  });
  it("takes a fast swipe as one step too, though its middle is as big as a click", () => {
    let state = WHEEL_REST;
    let steps = 0;
    [3, 9, 30, 80, 140, 120, 70, 30, 12, 5, 2].forEach((deltaY, event) => {
      const result = turn(state, deltaY, event * 16);
      state = result.state;
      steps += result.steps;
    });
    expect(steps).toBe(-1);
  });
  it("answers one slow, small notch straight away", () => {
    expect(turn(WHEEL_REST, -4, 1000).steps).toBe(1);
  });
  it("adds a pinch up, since a pinch does not coast", () => {
    let state = WHEEL_REST;
    const steps: number[] = [];
    for (let event = 0; event < 9; event += 1) {
      const result = turn(state, -10, event * 16, { pinch: true });
      state = result.state;
      steps.push(result.steps);
    }
    expect(steps).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  });
  it("ignores a wheel that says nothing", () => {
    expect(turn(WHEEL_REST, 0, 0)).toEqual({ state: WHEEL_REST, steps: 0 });
    expect(turn(WHEEL_REST, Number.NaN, 0).steps).toBe(0);
  });
  it("moves to the next whole zoom and stops at the ends", () => {
    const range = { min: 1, max: 5 };
    expect(steppedZoom(3, 1, range)).toBe(4);
    expect(steppedZoom(2.5, 1, range)).toBe(3);
    expect(steppedZoom(2.5, -1, range)).toBe(2);
    expect(steppedZoom(5, 1, range)).toBe(5);
    expect(steppedZoom(1, -1, range)).toBe(1);
  });
  it("steps a Safari pinch once it has opened or closed by a quarter", () => {
    expect(pinchScaleStep(1, 1.1)).toBe(0);
    expect(pinchScaleStep(1, 1.3)).toBe(1);
    expect(pinchScaleStep(1.3, 1)).toBe(-1);
    expect(pinchScaleStep(1, 0)).toBe(0);
  });
});

describe("camera follow", () => {
  it("keeps the farmer on the same screen pixel throughout a walk", () => {
    for (const [pixels, zoom] of [[931, 1.5], [1921, 4.5], [1179, 3], [2531, 5], [932, 1.5]]) {
      const positions = new Set<number>();
      for (let step = 0; step < 1000; step++) {
        const centre = Math.round((500 + step * 0.3) * zoom) / zoom;
        const edge = cameraEdge(centre, pixels, zoom);
        positions.add(Math.round((centre - edge) * zoom));
      }
      expect([...positions]).toEqual([Math.floor(pixels / 2)]);
      expect(cameraEdge(pixels / (2 * zoom), pixels, zoom)).toBe(0);
    }
  });
});
