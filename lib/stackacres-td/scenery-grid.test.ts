import { describe, expect, it } from "vitest";
import { SceneryGrid, type StillImage } from "@/components/arcade/stackacres-td/scenery-grid";

const CAMERA = 1;

function picture(x: number, y: number, width = 20, height = 20, originX = 0, originY = 0): StillImage {
  return { x, y, originX, originY, displayWidth: width, displayHeight: height, cameraFilter: 0 };
}

function view(x: number, y: number, width = 400, height = 200) {
  return { x, y, right: x + width, bottom: y + height };
}

const drawn = (image: StillImage) => (image.cameraFilter & CAMERA) === 0;

/** The picture's own outline against the screen, as the probe's "wrongly skipped" check reads it. */
function onScreen(image: StillImage, screen: ReturnType<typeof view>): boolean {
  const left = image.x - image.originX * image.displayWidth;
  const top = image.y - image.originY * image.displayHeight;
  return left < screen.right && left + image.displayWidth > screen.x && top < screen.bottom && top + image.displayHeight > screen.y;
}

describe("leaving still scenery out of the frame while it is off screen", () => {
  it("draws what is near the screen and leaves out what is far away", () => {
    const grid = new SceneryGrid(CAMERA);
    const near = picture(300, 100);
    const far = picture(3000, 2000);
    grid.add(near);
    grid.add(far);
    grid.update(view(0, 0));
    expect(drawn(near)).toBe(true);
    expect(drawn(far)).toBe(false);
    grid.update(view(2800, 1900));
    expect(drawn(near)).toBe(false);
    expect(drawn(far)).toBe(true);
  });

  it("never leaves out a picture whose outline touches the screen, wherever the camera goes", () => {
    const grid = new SceneryGrid(CAMERA);
    const pictures: StillImage[] = [];
    // A map's worth, with the anchors the game really uses: top left, foot, and a crown held by its trunk.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 600; i++) {
      const anchor = [[0, 0], [0.5, 1], [0.5, 0.9375]][i % 3];
      const made = picture(random() * 2000, random() * 1500, 8 + random() * 120, 8 + random() * 160, anchor[0], anchor[1]);
      pictures.push(made);
      grid.add(made);
    }
    let left = 0;
    for (let step = 0; step < 400; step++) {
      // Walks, a jump across the map now and then, and a change of zoom.
      const jump = step % 37 === 0;
      const x = jump ? random() * 1800 : (step * 11) % 1800;
      const y = jump ? random() * 1300 : (step * 7) % 1300;
      const screen = step % 50 < 25 ? view(x, y, 466, 215) : view(x, y, 233, 108);
      grid.update(screen);
      for (const each of pictures) {
        if (onScreen(each, screen)) expect(drawn(each)).toBe(true);
        else if (!drawn(each)) left += 1;
      }
    }
    // And it is doing its job: most of the map is left out most of the time.
    expect(left).toBeGreaterThan(600 * 400 * 0.7);
  });

  it("uses the walls of a fixed building instead of the sweep of a rotating picture", () => {
    const grid = new SceneryGrid(CAMERA);
    const building = picture(650, 100, 300, 200);
    grid.add(building, false);
    grid.update(view(0, 0));
    expect(drawn(building)).toBe(false);
    grid.update(view(260, 0));
    expect(drawn(building)).toBe(true);
    grid.update(view(948, 0));
    expect(drawn(building)).toBe(true);
  });

  it("covers a picture however it is turned about its anchor", () => {
    const grid = new SceneryGrid(CAMERA);
    // A tree 160 tall held by its foot, standing 150 below the screen. Felled, it lies 160 to one side.
    const tree = picture(500, 350, 40, 160, 0.5, 1);
    grid.add(tree);
    grid.update(view(0, 0, 400, 200));
    expect(drawn(tree)).toBe(true);
  });

  it("does no work while the screen stays over the same squares", () => {
    const grid = new SceneryGrid(CAMERA);
    const far = picture(3000, 2000);
    grid.add(far);
    grid.update(view(0, 0));
    let writes = 0;
    let filter = far.cameraFilter;
    Object.defineProperty(far, "cameraFilter", { get: () => filter, set: (value: number) => { writes += 1; filter = value; } });
    for (let x = 0; x < 60; x++) grid.update(view(x, 0));
    expect(writes).toBe(0);
  });

  it("leaves another camera's filter alone, and ignores a picture added twice", () => {
    const grid = new SceneryGrid(CAMERA);
    const far = picture(3000, 2000);
    far.cameraFilter = 4;
    grid.add(far);
    grid.add(far);
    grid.update(view(0, 0));
    expect(far.cameraFilter).toBe(4 | CAMERA);
    grid.update(view(2800, 1900));
    expect(far.cameraFilter).toBe(4);
    grid.update(view(0, 0));
    expect(far.cameraFilter).toBe(4 | CAMERA);
  });

  it("places a picture added after the screen is set, and forgets everything on clear", () => {
    const grid = new SceneryGrid(CAMERA);
    grid.update(view(0, 0));
    const near = picture(100, 100);
    const far = picture(3000, 2000);
    grid.add(near);
    grid.add(far);
    expect(drawn(near)).toBe(true);
    expect(drawn(far)).toBe(false);
    grid.clear();
    const next = picture(100, 100);
    grid.add(next);
    expect(drawn(next)).toBe(false);
    grid.update(view(0, 0));
    expect(drawn(next)).toBe(true);
  });
});
