import type Phaser from "phaser4";
import { floorFrame, pathKey } from "@/lib/stackacres/cobblestone";
import { fenceFrame, fenceKey } from "@/lib/stackacres/fences";

/** Temporary scenery for the coach, lit by the farm's daylight layer. No
 * collision tiles, inventory or placed pieces change during the movie. */
export function homecomingLane(scene: Phaser.Scene) {
  const lane = scene.add.container(0, 0).setDepth(1000);
  const path = new Set<string>();
  const fence = new Set<string>();
  for (let x = 0; x < 40; x++) {
    for (let y = 25; y <= 28; y++) path.add(pathKey(x, y));
    if (x < 16 || x > 21) fence.add(fenceKey(x, 24));
  }
  for (let x = 0; x < 40; x++) {
    for (let y = 25; y <= 28; y++) {
      lane.add(scene.add.image(x * 16, y * 16 + 8, "floors", floorFrame("dirt", path, x, y))
        .setOrigin(0).setDisplaySize(16, 16));
    }
    if (fence.has(fenceKey(x, 24))) {
      lane.add(scene.add.image(x * 16, 374, "fence", fenceFrame(fence, x, 24)).setOrigin(0));
    }
  }
  // Worn patches of gravel on the two wheel tracks. Keep the scatter
  // deterministic so replaying the shot leaves every stone in place.
  const gravel = scene.add.graphics();
  for (let i = 0; i < 260; i++) {
    const x = (i * 157) % 640;
    const y = Math.round(430 + Math.sin(i * 33) * 14 + Math.sin(i * 3) * 7);
    gravel.fillStyle(i % 3 ? 0xffd98e : 0x733b25, 0.28).fillRect(x, y, 1 + i % 5, 1);
  }
  lane.add(gravel);
  const prop = (frame: string, x: number, y: number) =>
    lane.add(scene.add.image(x, y, "yard-decor", frame).setOrigin(0.5, 1));
  prop("flower-box", 209, 337);
  prop("flower-box", 242, 337);
  prop("sunflower-pot", 280, 340);
  prop("orange-tree", 424, 371);
  prop("garden-cart", 437, 390);
  prop("milk-can", 409, 392);
  prop("signpost", 418, 407);
  prop("flower-bucket", 392, 410);
  prop("crate", 176, 406);
  prop("flower-bucket", 190, 409);
  prop("shade-tree", 67, 508);
  prop("peach-tree", 135, 510);
  prop("apple-tree", 541, 509);
  prop("lemon-tree", 489, 527);
  return lane;
}
