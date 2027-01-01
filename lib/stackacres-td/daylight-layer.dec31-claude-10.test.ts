import { describe, expect, it, vi } from "vitest";
import { DaylightLayer, type LightPoint } from "@/components/arcade/stackacres-td/daylight-layer";
import { BEYOND } from "@/components/arcade/stackacres-td/scene-settings";

vi.mock("phaser4", () => ({ default: { WEBGL: 2, BlendModes: { ADD: 1, MULTIPLY: 2 }, Geom: { Rectangle: class {} } } }));

interface Made {
  kind: "rectangle" | "image";
  args: unknown[];
  destroy: () => void;
}

/** A scene that only remembers what is on it. Every setter a display object offers returns the object. */
function fakeScene() {
  const live = new Set<Made>();
  const make = (kind: Made["kind"], args: unknown[]) => {
    const made: Made = { kind, args, destroy: () => void live.delete(made) };
    const object: Made = new Proxy(made, {
      get: (target, key) => (key in target ? target[key as keyof Made] : key === "width" || key === "height" ? 16 : () => object),
    });
    live.add(made);
    return object;
  };
  const scene = {
    sys: { game: { renderer: { type: 2 } } },
    textures: { exists: () => false, createCanvas: () => null },
    add: {
      rectangle: (...args: unknown[]) => make("rectangle", args),
      image: (...args: unknown[]) => make("image", args),
    },
  };
  return { scene: scene as unknown as ConstructorParameters<typeof DaylightLayer>[0], live };
}

const LIGHTS: LightPoint[] = [{ kind: "lamp", x: 40, y: 40 }];

/** One walk into an area, as the map does it: the last area's pictures go, then the light is built again. */
function enter(layer: DaylightLayer, live: Set<Made>, indoor: boolean) {
  for (const object of [...live]) object.destroy();
  layer.build(640, 480, LIGHTS, indoor, "props:test", [], () => 1);
  return tint(live);
}

/** The night tint is the one big rectangle; moths are the 1px ones. */
const tint = (live: Set<Made>) => [...live].filter(({ kind, args }) => kind === "rectangle" && (args[2] as number) > 1);

describe("daylight layer across areas", () => {
  it("tints everything the forest backdrop can show outdoors", () => {
    const { scene, live } = fakeScene();
    const [overlay] = enter(new DaylightLayer(scene, (object) => object), live, false);
    expect(overlay.args.slice(0, 4)).toEqual([-BEYOND, -BEYOND, 640 + BEYOND * 2, 480 + BEYOND * 2]);
  });

  it("keeps a room's tint close about it", () => {
    const { scene, live } = fakeScene();
    const [overlay] = enter(new DaylightLayer(scene, (object) => object), live, true);
    expect(overlay.args.slice(0, 4)).toEqual([-160, -160, 960, 800]);
  });

  it("holds one tint and the same lights however often an area is entered", () => {
    const { scene, live } = fakeScene();
    const layer = new DaylightLayer(scene, (object) => object);
    const placed = [{ kind: "lantern" as const, x: 90, y: 90, foot: 100, fire: true }];
    const sizes = [false, true].map((indoor) => {
      enter(layer, live, indoor);
      layer.setPlacedLights(placed);
      return live.size;
    });
    for (let i = 0; i < 6; i += 1) {
      const indoor = i % 2 === 1;
      expect(enter(layer, live, indoor)).toHaveLength(1);
      layer.setPlacedLights(placed);
      layer.setPlacedLights(placed);
      expect(live.size).toBe(sizes[i % 2]);
    }
  });
});
