import type Phaser from "phaser4";

/** A handline tied at the centre, crossed strands and corks around a weighted rim. */
export function castNetTexture(scene: Phaser.Scene): string {
  const key = "cast-net";
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 37, 23);
  if (!texture) return key;
  const ctx = texture.context;
  // Work on the same whole-pixel grid as the farmer.
  for (let y = -9; y <= 9; y++) {
    for (let x = -16; x <= 16; x++) {
      const r = Math.hypot(x / 16, y / 9);
      if (r > 1.06) continue;
      const strand = (x + y) % 5 === 0 || (x - y) % 5 === 0;
      ctx.fillStyle = r > 0.98 ? "#493348" : r > 0.87 ? "#f9d48b" : strand ? "#dcf5ec" : "#22688366";
      ctx.fillRect(18 + x, 11 + y, 1, 1);
    }
  }
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const x = Math.round(18 + 16 * Math.cos(angle));
    const y = Math.round(11 + 9 * Math.sin(angle));
    ctx.fillStyle = "#392038";
    ctx.fillRect(x - 2, y - 2, 5, 5);
    ctx.fillStyle = i % 2 ? "#9aa8bd" : "#ed8542";
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = "#fff0b0";
    ctx.fillRect(x - 1, y - 1, 2, 1);
  }
  ctx.fillStyle = "#432944";
  ctx.fillRect(16, 9, 5, 5);
  ctx.fillStyle = "#ffcd70";
  ctx.fillRect(17, 10, 3, 3);
  texture.refresh();
  return key;
}
