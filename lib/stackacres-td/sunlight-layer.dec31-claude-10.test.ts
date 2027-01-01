import { describe, expect, it, vi } from "vitest";
import { SunlightLayer } from "@/components/arcade/stackacres-td/sunlight-layer";

vi.mock("phaser4", () => ({ default: { WEBGL: 2, BlendModes: { ADD: 1, MULTIPLY: 2 }, Geom: { Rectangle: class {} } } }));

type Args = ConstructorParameters<typeof SunlightLayer>;
type Canopy = Parameters<SunlightLayer["lightCanopy"]>[0];

/** A picture that keeps where it was put. The rest of its setters do nothing. */
function picture(x: number, y: number) {
  const state: Record<string, unknown> = { x, y, width: 16, height: 16, alpha: 1, visible: true, scaleX: 1, scaleY: 1, originX: 0, originY: 0, depth: 1, texture: { key: "t" }, frame: { name: "f", width: 16, height: 16 } };
  const object: Canopy = new Proxy(state, {
    get: (target, key: string) => {
      if (key in target) return target[key];
      if (key === "setPosition") return (nx: number, ny: number) => (Object.assign(target, { x: nx, y: ny }), object);
      return () => object;
    },
    set: (target, key: string, value) => ((target[key] = value), true),
  }) as unknown as Canopy;
  return object;
}

function layer() {
  const scene = {
    sys: { game: { renderer: { type: 2 } } },
    textures: { exists: () => true },
    add: { image: (x: number, y: number) => picture(x, y) },
    cameras: { main: { width: 844, height: 390, zoom: 2 } },
  };
  return new SunlightLayer(scene as unknown as Args[0], (object) => object, { add: () => undefined } as unknown as Args[2]);
}

const VIEW = { x: 0, y: 0, width: 422, height: 195, right: 422, bottom: 195, centerX: 211, centerY: 97 } as Parameters<SunlightLayer["update"]>[3];

describe("sunlit treetops", () => {
  it("go with a crown that jumps under the axe, and back with it", () => {
    const sun = layer();
    sun.build(640, 480, false);
    const crown = picture(100, 80);
    const lit = sun.lightCanopy(crown, 100, 80, 0, false)!;
    crown.x = 101.5;
    sun.update(1000, 16, false, VIEW);
    expect([lit.x, lit.y]).toEqual([101.5, 80]);
    crown.x = 100;
    sun.update(1016, 16, false, VIEW);
    expect([lit.x, lit.y]).toEqual([100, 80]);
  });

  it("are not made indoors", () => {
    const sun = layer();
    sun.build(320, 176, true);
    expect(sun.lightCanopy(picture(1, 1), 1, 1, 0, false)).toBeNull();
  });
});
