import type Phaser from "phaser";
import { expect, it, vi } from "vitest";
import { SeeThrough } from "@/components/arcade/stackacres-td/see-through";
import { SEE_THROUGH_ALPHA } from "./see-through";

it("shares one readback across copies, restores old cells and ignores distant scenery", () => {
  const getImageData = vi.fn(() => ({ data: new Uint8Array(32 * 64 * 4).fill(255) }));
  const ctx = { canvas: {}, drawImage: vi.fn(), getImageData };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
  try {
    const fade = new SeeThrough({} as Phaser.Scene);
    const frame = { cutWidth: 32, cutHeight: 64, source: {} };
    const tree = (x: number) => ({
      x, y: 60, width: 32, height: 64, displayHeight: 64,
      displayOriginX: 0, displayOriginY: 0, scaleX: 1, scaleY: 1,
      visible: true, frame, texture: { key: "props:city" },
      getBounds: () => ({ x, y: 60, right: x + 32, bottom: 124 }),
      setAlpha: vi.fn(),
    });
    const trees = [tree(80), tree(480), tree(880)];
    fade.track(trees.map(t => ({ images: [t as unknown as Phaser.GameObjects.Image], baseY: 124 })));
    fade.update({ x: 96, y: 100 }, 16, true);
    expect(trees[0].setAlpha).toHaveBeenCalledWith(SEE_THROUGH_ALPHA);
    fade.update({ x: 496, y: 100 }, 16, true);
    expect(trees[0].setAlpha).toHaveBeenLastCalledWith(1);
    expect(trees[1].setAlpha).toHaveBeenCalledWith(SEE_THROUGH_ALPHA);
    expect(trees[2].setAlpha).not.toHaveBeenCalled();
    expect(getImageData).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
