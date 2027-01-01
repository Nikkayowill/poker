import type { CityView } from "./city-view";

/** What the grid needs of a picture: where it is anchored, how big it is drawn, and Phaser's own switch for leaving
 *  an object out of a camera's frame (`cameraFilter`), which costs nothing to test. */
export interface StillImage {
  x: number;
  y: number;
  originX: number;
  originY: number;
  displayWidth: number;
  displayHeight: number;
  cameraFilter: number;
}

interface Member {
  image: StillImage;
  /** How many of the squares it lies in are near the screen. Drawn while this is above zero. */
  near: number;
}

const CELL = 48;
/** Kept drawn this far past the screen's edge, in map units. */
const MARGIN = 16;
/** Maps are a few thousand units across; this keeps a negative square's number from colliding with a positive one. */
const ROW = 4096;
const OFFSET = 1024;

/**
 * Leaves scenery that stands still out of the frame while it is off screen.
 *
 * `cullScenery` asks every picture, every frame, whether it is on screen: a thousand questions a frame in town, and
 * the Homestead, with as many pictures, was never asked at all and drew every one. This sorts the pictures into
 * squares once, when the map is built, and only does any work when the screen moves onto a new row or column of
 * squares, a few times a second at a walk.
 *
 * Only for pictures that stay where they were put. A picture may sway, turn about its anchor, shrink and grow back
 * inside its own outline, and be hidden or shown by anyone: none of that is touched. One that travels (a truck, a
 * person) must not be added; give it `cullScenery`.
 */
export class SceneryGrid {
  private cells = new Map<number, Member[]>();
  private known = new WeakSet<StillImage>();
  private x0 = 0;
  private y0 = 0;
  private x1 = -1;
  private y1 = -1;

  /** `camera` is the id of the camera the scenery is drawn by. */
  constructor(private readonly camera: number) {}

  /** Forget every picture: the map is being rebuilt and they are gone. */
  clear(): void {
    this.cells = new Map();
    this.known = new WeakSet();
    this.x1 = this.x0 - 1;
    this.y1 = this.y0 - 1;
  }

  add(image: StillImage, rotates = true): void {
    if (this.known.has(image)) return;
    this.known.add(image);
    // The farthest corner from the anchor, so the square covers the picture however it is turned about it. A crown
    // sways about its trunk and a felled tree goes right over.
    const left = image.originX * image.displayWidth;
    const up = image.originY * image.displayHeight;
    const right = image.displayWidth - left;
    const down = image.displayHeight - up;
    // A building never turns. A circle around its upper left corner can otherwise
    // put it on screen hundreds of units before the camera reaches its wall.
    const reach = rotates ? Math.hypot(Math.max(left, right), Math.max(up, down)) : null;
    const member: Member = { image, near: 0 };
    const x0 = Math.floor((image.x - (reach ?? left)) / CELL);
    const x1 = Math.floor((image.x + (reach ?? right)) / CELL);
    const y0 = Math.floor((image.y - (reach ?? up)) / CELL);
    const y1 = Math.floor((image.y + (reach ?? down)) / CELL);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const key = (cy + OFFSET) * ROW + cx + OFFSET;
        const cell = this.cells.get(key);
        if (cell) cell.push(member);
        else this.cells.set(key, [member]);
        if (cx >= this.x0 && cx <= this.x1 && cy >= this.y0 && cy <= this.y1) member.near += 1;
      }
    }
    if (member.near === 0) image.cameraFilter |= this.camera;
  }

  /** `view` is what the camera will show this frame, in map units. */
  update(view: CityView): void {
    const x0 = Math.floor((view.x - MARGIN) / CELL);
    const y0 = Math.floor((view.y - MARGIN) / CELL);
    const x1 = Math.floor((view.right + MARGIN) / CELL);
    const y1 = Math.floor((view.bottom + MARGIN) / CELL);
    if (x0 === this.x0 && y0 === this.y0 && x1 === this.x1 && y1 === this.y1) return;
    // Bring the new squares in before letting the old ones go, so a picture lying in both is never switched off
    // and on again.
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (cx >= this.x0 && cx <= this.x1 && cy >= this.y0 && cy <= this.y1) continue;
        const cell = this.cells.get((cy + OFFSET) * ROW + cx + OFFSET);
        if (!cell) continue;
        for (const member of cell) if (member.near++ === 0) member.image.cameraFilter &= ~this.camera;
      }
    }
    for (let cy = this.y0; cy <= this.y1; cy++) {
      for (let cx = this.x0; cx <= this.x1; cx++) {
        if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) continue;
        const cell = this.cells.get((cy + OFFSET) * ROW + cx + OFFSET);
        if (!cell) continue;
        for (const member of cell) if (--member.near === 0) member.image.cameraFilter |= this.camera;
      }
    }
    this.x0 = x0;
    this.y0 = y0;
    this.x1 = x1;
    this.y1 = y1;
  }
}
