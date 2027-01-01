import { describe, expect, it, vi } from "vitest";
import type Phaser from "phaser4";
import { SeeThrough } from "@/components/arcade/stackacres-td/see-through";
import {
  TAP_FOOT,
  tapPassesThrough,
} from "./see-through";

describe("tapPassesThrough", () => {
  it("lets a tap through a faded crown to the bed behind it", () => {
    expect(tapPassesThrough(true, 200, 170)).toBe(true);
  });

  it("still catches a tap on the foot it stands on", () => {
    expect(tapPassesThrough(true, 200, 200 - TAP_FOOT + 2)).toBe(false);
  });
});

it("reads a farm prop once across repeated probes and mirrored copies", () => {
  const getImageData = vi.fn(() => ({ data: [0, 0, 0, 0, 0, 0, 0, 255] }));
  const context = { canvas: {}, drawImage: vi.fn(), getImageData };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const props = new SeeThrough({} as Phaser.Scene);
    const sprite = {
      x: 0, y: 0, scaleX: 1, scaleY: 1, displayOriginX: 0, displayOriginY: 0,
      width: 2, height: 1, texture: { key: "props:homestead" },
      frame: { cutWidth: 2, cutHeight: 1, cutX: 0, cutY: 0, source: {} },
    } as unknown as Phaser.GameObjects.Image;
    expect(props.solidAt(sprite, 0.25, 0)).toBe(false);
    expect(props.solidAt(sprite, 1.25, 0)).toBe(true);
    sprite.flipX = true;
    expect(props.solidAt(sprite, 0.25, 0)).toBe(true);
    expect(props.solidAt(sprite, 1.25, 0)).toBe(false);
    expect(getImageData).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
