import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STACKACRES_ZONES, ZONE_IDS } from "./zones";

const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("the district map", () => {
  it("gives every district a label, a blurb and a gate inside its own bounds", () => {
    for (const id of ZONE_IDS) {
      const zone = STACKACRES_ZONES[id];
      expect(zone.id).toBe(id);
      expect(zone.label.length).toBeGreaterThan(3);
      expect(zone.blurb.length).toBeGreaterThan(10);
      expect(zone.bounds.width).toBeGreaterThan(0);
      expect(zone.bounds.height).toBeGreaterThan(0);
      // Arriving somewhere means arriving INSIDE it.
      expect(zone.approach.x).toBeGreaterThanOrEqual(zone.bounds.x);
      expect(zone.approach.x).toBeLessThanOrEqual(zone.bounds.x + zone.bounds.width);
      expect(zone.approach.y).toBeGreaterThanOrEqual(zone.bounds.y);
      expect(zone.approach.y).toBeLessThanOrEqual(zone.bounds.y + zone.bounds.height);
    }
  });

  it("never overlaps two districts", () => {
    for (let i = 0; i < ZONE_IDS.length; i += 1) {
      for (let j = i + 1; j < ZONE_IDS.length; j += 1) {
        const a = STACKACRES_ZONES[ZONE_IDS[i]].bounds;
        const b = STACKACRES_ZONES[ZONE_IDS[j]].bounds;
        expect(overlaps(a, b), `${ZONE_IDS[i]} overlaps ${ZONE_IDS[j]}`).toBe(false);
      }
    }
  });

  it("packs every district onto the grid: no gap wider than one road to the farm or a neighbour", () => {
    // The Grid Bench layout: a district is its pen plus 16, neighbours meet
    // on a road's centreline, and nothing sits a walk apart any more. The
    // farm's own rect is 16 off the roads (its edge is a road's edge), so
    // the nearest other block is never more than a road width away.
    const gapBetween = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => {
      const gapX = Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width));
      const gapY = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height));
      return Math.max(gapX, gapY);
    };
    for (const id of ZONE_IDS.filter((zone) => zone !== "farmstead")) {
      const b = STACKACRES_ZONES[id].bounds;
      const others = ZONE_IDS.filter((other) => other !== id).map((other) => STACKACRES_ZONES[other].bounds);
      const nearest = Math.min(...others.map((other) => gapBetween(b, other)));
      expect(nearest, `${id} overlaps something`).toBeGreaterThanOrEqual(0);
      expect(nearest, `${id} is a walk from everything`).toBeLessThanOrEqual(32);
    }
  });
});

describe("the signpost's swatches match the ground they name", () => {
  // The same class of guard props.test.ts puts on PROP_SIZE: two hand-written
  // copies of one number with nothing holding them together is the drift this
  // codebase has already been bitten by (STAKES_TIERS, the wager ladders).
  // The CSS cannot import the module, so the test reads the CSS.
  it("keeps 52-stackacres.css's --sa-zone-* tokens equal to each district's swatchColor", () => {
    const css = readFileSync(join(process.cwd(), "app/styles/52-stackacres.css"), "utf8");
    for (const id of ZONE_IDS) {
      const zone = STACKACRES_ZONES[id];
      const declared = new RegExp(`--sa-zone-${id}:\\s*([^;]+);`).exec(css);
      expect(declared, `no --sa-zone-${id} token in 52-stackacres.css`).not.toBeNull();
      const value = declared![1].trim();
      // The farmstead's token defers to --sa-grass, which is the grass
      // painter's own fill and already has its own comment saying so.
      const hex = value.startsWith("var(")
        ? (/--sa-grass:\s*(#[0-9a-f]{6})/i.exec(css) ?? [])[1]
        : value;
      expect(hex?.toLowerCase(), `--sa-zone-${id} drifted from zones.ts`).toBe(
        `#${zone.swatchColor.toString(16).padStart(6, "0")}`,
      );
    }
  });
});

