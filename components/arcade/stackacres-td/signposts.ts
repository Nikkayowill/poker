import type * as Phaser from "phaser";
import { paintSignpost, SIGN_PALETTE, type SignPixels } from "@/lib/stackacres-td/signpost-art";
import { signpostsIn, signpostTile, type Signpost } from "@/lib/stackacres-td/signposts";

/** The art is drawn at twice the map's density, like the props sheet, and shown at half size. */
const SIGN_SCALE = 0.5;

function textureKey(sign: Signpost): string {
  return `signpost:${sign.id}`;
}

/** Draws the post into a texture once; later calls are free. */
function ensureTexture(scene: Phaser.Scene, sign: Signpost): SignPixels {
  const art = paintSignpost(sign.boards);
  const key = textureKey(sign);
  if (scene.textures.exists(key)) return art;
  const texture = scene.textures.createCanvas(key, art.width, art.height);
  if (!texture) return art;
  const ctx = texture.getContext();
  art.rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      const colour = SIGN_PALETTE[cell];
      if (!colour) return;
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, 1, 1);
    });
  });
  texture.refresh();
  scene.textures.get(key).setFilter(0);
  return art;
}

/**
 * Stands this area's signposts on the map. Returns the squares their posts take up, so the walk grid can
 * treat them like any other prop. `keep` hands each image to the scene so it is cleared with the area.
 */
export function placeSignposts(
  scene: Phaser.Scene,
  area: string,
  tile: number,
  keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
): [number, number][] {
  const squares: [number, number][] = [];
  for (const sign of signpostsIn(area)) {
    const art = ensureTexture(scene, sign);
    keep(
      scene.add
        .image(sign.x, sign.y, textureKey(sign))
        .setOrigin(art.anchorX / art.width, art.anchorY / art.height)
        .setScale(SIGN_SCALE)
        .setDepth(sign.y),
    );
    squares.push(signpostTile(sign, tile));
  }
  return squares;
}
