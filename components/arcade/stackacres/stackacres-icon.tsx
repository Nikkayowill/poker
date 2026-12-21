"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import clsx from "clsx";
import { CROP_ICON_SPRITE, ICON_SPRITE_OVERRIDE, paintIcon, type PainterName } from "./stackacres-art";
import { isSpriteName, onSpriteReady, spriteImage } from "./stackacres-sprites";
import { LIMEZU_PRODUCE_ASSET, LIMEZU_SEED_ASSET } from "./stock-icon";

/**
 * One of the StackAcres's vector painters, drawn into a small DOM canvas.
 *
 * This replaces every pixel-art `<img>` in the chrome (tool icons, seed
 * chips, the HUD purse/feed, the store's barn rows) now that the world
 * itself is vector art rather than a tile sheet -- an `<img>` here would be
 * the one place left where the old Kenney tiles still showed through.
 * `stackacres-art.ts` has no Phaser import, so this component never pulls the
 * game engine into a page that has not opened the map yet.
 *
 * Sized by CSS (`.sa-ico` and its per-context overrides in 52-stackacres.css),
 * the same contract the old `<img>` icons had -- the canvas's own width/height
 * attribute is in device pixels (via `paintIcon`'s own DPR handling), not the
 * CSS box, so the art stays sharp at any zoom the OS throws at it.
 */
export interface StackAcresIconProps {
  name: PainterName;
  /** CSS pixels, square. */
  size?: number;
  className?: string;
  variant?: "produce" | "seed";
}

export function StackAcresIcon({ name, size = 24, className, variant = "produce" }: StackAcresIconProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const asset = (variant === "seed" ? LIMEZU_SEED_ASSET[name] : LIMEZU_PRODUCE_ASSET[name]);
  const assetSize = size <= 16 ? 16 : size <= 24 ? 24 : 32;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || asset) return;
    paintIcon(canvas, name, size);
    // Some of the painters draw an image once it has arrived (the seed strip
    // reaches `cow` and `hen`), so paint again when it does -- otherwise the
    // strip keeps the drawn cow while the world shows the generated one,
    // which is exactly the kind of mismatch that gets noticed.
    //
    // Only for a painter that HAS a sprite, and only until that one sprite
    // lands. An `ico-` badge is drawn shapes the whole way down and has
    // nothing to wait for; subscribing it to every sprite in the game is what
    // used to drag the entire image cache into memory behind a gold coin.
    // A crop icon is the odd one out: it draws a sprite (`cropIcon` in
    // stackacres-art.ts), just not one filed under its OWN name the way
    // `cow` draws `cow`'s -- `CROP_ICON_SPRITE` is the lookup from an icon
    // name like "ico-carrot" to the sprite it actually waits on ("carrot2").
    const cropSprite = CROP_ICON_SPRITE[name] ?? ICON_SPRITE_OVERRIDE[name];
    if (cropSprite) {
      if (spriteImage(cropSprite)) return;
      return onSpriteReady(() => paintIcon(canvas, name, size));
    }
    if (!isSpriteName(name) || spriteImage(name)) return;
    return onSpriteReady(() => paintIcon(canvas, name, size));
  }, [asset, name, size]);

  if (asset) {
    return (
      <span
        className={clsx("sa-asset-icon", className)}
        style={{
          "--sa-asset": `url("/stackacres-td/icons/${asset}-${assetSize}.png")`,
          width: size,
          height: size,
        } as CSSProperties}
        aria-hidden="true"
      />
    );
  }

  return <canvas ref={ref} className={clsx("sa-ico", className)} aria-hidden="true" />;
}
