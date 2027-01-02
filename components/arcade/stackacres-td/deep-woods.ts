import type Phaser from "phaser4";
import { WOODS_HABITATS, WOODS_HABITAT_IDS, woodsEncounterIsCurrent, woodsPeriod, woodsQuarry, type WoodsEncounter, type WoodsHabitat } from "@/lib/stackacres/deep-woods";
import type { Grid, Point } from "@/lib/stackacres-td/movement";
import { approachOf, PICKED_OUT, SHOT_REACH, type BandAnimal } from "@/lib/stackacres/hunt-band";
import type { HuntPick } from "@/lib/stackacres/hunt-shot";
import { QUARRY_CATALOGUE, type HuntingWeapon } from "@/lib/stackacres/hunting";
import { stalkSound } from "@/lib/audio/stackacres-sfx";
import { BINOCULAR_REACH, HuntGround } from "./hunt-ground";

interface WoodsAnimal {
  encounter: WoodsEncounter;
  animalId: number;
}

export interface WoodsPick extends WoodsAnimal {
  pick: HuntPick;
}

interface OccupiedHabitat {
  encounter: WoodsEncounter;
  ground: HuntGround;
}

export interface WoodsMarkStatus {
  name: string;
  state: "ready" | "far" | "hidden" | "observed";
}

const LAST_SEEN_MS = 2_200;
const VISIBLE_MARK_REACH = PICKED_OUT + 70;

/** Ambient bands belong to the map. The farm only opens a paid attempt when a player raises a weapon. */
export class DeepWoods {
  private readonly bands = new Map<WoodsHabitat, OccupiedHabitat>();
  private readonly cleared = new Map<WoodsHabitat, number>();
  private period: number | null = null;
  private reached = false;
  private closest: HuntGround | null = null;
  active: WoodsEncounter | null = null;
  private marked: (WoodsAnimal & { at: Point; until: number }) | null = null;
  private marker: Phaser.GameObjects.Graphics | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
    private readonly onLost: (charged: boolean) => void,
    private readonly onReach: (inReach: boolean) => void,
    private readonly onFled: NonNullable<Parameters<typeof HuntGround.inHabitat>[4]["onFled"]>,
  ) {}

  update(grid: Grid, farmer: Point, time: number, delta: number, speed: number, farmMs: number, hour: number, rainy: boolean, reduced: boolean, weapon?: HuntingWeapon, binoculars = false): void {
    const period = woodsPeriod(farmMs);
    if (this.period !== period) {
      this.period = period;
      for (const habitat of WOODS_HABITAT_IDS) {
        const present = this.bands.get(habitat);
        if (present || this.cleared.get(habitat) === period) continue;
        this.populate(grid, { habitat, period }, rainy);
      }
    }
    this.closest = null;
    let closestDistance = Infinity;
    for (const [habitat, { encounter, ground }] of this.bands) {
      const distance = ground.nearest(farmer);
      if (distance > 270 && !woodsEncounterIsCurrent(encounter, farmMs) && this.active !== encounter) {
        if (this.marked?.encounter === encounter) this.clearMark();
        ground.end();
        this.bands.delete(habitat);
        this.populate(grid, { habitat, period }, rainy);
        continue;
      }
      if (distance >= closestDistance) continue;
      closestDistance = distance;
      this.closest = ground;
    }
    for (const { ground } of this.bands.values()) ground.update(time, delta, farmer, speed, hour, reduced, ground === this.closest, binoculars);
    this.drawMark(farmer, time, binoculars);
    this.setReached(!!weapon && this.pick(farmer, null, weapon, farmMs) !== null);
  }

  private setReached(reached: boolean): void {
    if (reached === this.reached) return;
    this.reached = reached;
    this.onReach(reached);
  }

  private populate(grid: Grid, encounter: WoodsEncounter, raining: boolean): void {
    const { habitat, period } = encounter;
    const ground = HuntGround.inHabitat(this.scene, grid, this.keep, WOODS_HABITATS[habitat], {
      ...woodsQuarry(encounter),
      raining,
      onSound: stalkSound,
      onReach: () => {},
      onFled: this.onFled,
      onLost: (charged) => {
        this.remove(encounter);
        if (this.active === encounter) this.onLost(charged);
      },
    });
    if (ground) this.bands.set(habitat, { encounter, ground });
    else this.cleared.set(habitat, period);
  }

  pick(farmer: Point, at: Point | null, weapon: HuntingWeapon, farmMs: number): WoodsPick | null {
    if (!at && this.marked) return this.pickAnimal(this.marked, farmer, weapon, farmMs);
    let best: WoodsPick | null = null;
    let closest = Infinity;
    for (const { encounter, ground } of this.bands.values()) {
      if (this.active ? this.active !== encounter : !woodsEncounterIsCurrent(encounter, farmMs)) continue;
      const animal = at ? ground.hit(at, farmer, weapon) : ground.inSight(farmer, weapon);
      if (!animal) continue;
      const distance = at ? Math.hypot(animal.x - at.x, animal.y - 12 - at.y) : Math.hypot(animal.x - farmer.x, animal.y - farmer.y);
      if (distance >= closest) continue;
      closest = distance;
      best = this.aimFor({ encounter, animalId: animal.id }, ground, animal, farmer);
    }
    return best;
  }

  private aimFor(target: WoodsAnimal, ground: HuntGround, animal: BandAnimal, farmer: Point): WoodsPick {
    return { encounter: target.encounter, animalId: target.animalId, pick: { antlers: animal.antlers, young: animal.young, stalk: ground.score(animal, farmer), approach: approachOf(animal, farmer) } };
  }

  private resolve(target: WoodsAnimal): { ground: HuntGround; animal: BandAnimal } | null {
    const band = this.bands.get(target.encounter.habitat);
    if (band?.encounter !== target.encounter) return null;
    const animal = band.ground.band.animals[target.animalId];
    return animal && animal.act !== "gone" ? { ground: band.ground, animal } : null;
  }

  pickAnimal(target: WoodsAnimal, farmer: Point, weapon: HuntingWeapon, farmMs: number): WoodsPick | null {
    if (this.active ? this.active !== target.encounter : !woodsEncounterIsCurrent(target.encounter, farmMs)) return null;
    const resolved = this.resolve(target);
    if (!resolved || resolved.ground.band.phase !== "feeding" || !resolved.ground.canSee(resolved.animal, farmer, SHOT_REACH[weapon])) return null;
    return this.aimFor(target, resolved.ground, resolved.animal, farmer);
  }

  mark(at: Point, farmer: Point, time: number): void {
    let closest = Infinity;
    for (const { encounter, ground } of this.bands.values()) {
      if (this.active && this.active !== encounter) continue;
      const animal = ground.spot(at, farmer);
      if (!animal) continue;
      const distance = Math.hypot(at.x - animal.x, at.y - (animal.y - 12));
      if (distance >= closest) continue;
      closest = distance;
      this.marked = { encounter, animalId: animal.id, at: { x: animal.x, y: animal.y }, until: time + LAST_SEEN_MS };
    }
  }

  markStatus(farmer: Point, farmMs: number, binoculars: boolean, weapon?: HuntingWeapon): WoodsMarkStatus | null {
    const marked = this.marked;
    const resolved = marked && this.resolve(marked);
    if (!marked || !resolved) return null;
    const { ground, animal } = resolved;
    const name = QUARRY_CATALOGUE[animal.species].label;
    if (weapon && this.pickAnimal(marked, farmer, weapon, farmMs)) return { name, state: "ready" };
    if (!ground.canSee(animal, farmer, binoculars ? BINOCULAR_REACH : VISIBLE_MARK_REACH)) return { name, state: "hidden" };
    const tooFar = weapon && Math.hypot(animal.x - farmer.x, animal.y - farmer.y) > SHOT_REACH[weapon];
    return { name, state: tooFar ? "far" : "observed" };
  }

  clearMark(): void {
    this.marked = null;
    if (this.marker?.scene) this.marker.clear();
  }

  private drawMark(farmer: Point, time: number, binoculars: boolean): void {
    const marked = this.marked;
    const resolved = marked && this.resolve(marked);
    if (!marked || !resolved) return;
    const visible = resolved.ground.canSee(resolved.animal, farmer, binoculars ? BINOCULAR_REACH : VISIBLE_MARK_REACH);
    if (visible) {
      marked.at = { x: resolved.animal.x, y: resolved.animal.y };
      marked.until = time + LAST_SEEN_MS;
    }
    this.marker ??= this.keep(this.scene.add.graphics().setDepth(9_985));
    this.marker.clear();
    if (!visible && time >= marked.until) return;
    const { x, y } = marked.at;
    const top = y - 32;
    this.marker.lineStyle(2, 0xffe5a0, visible ? 1 : 0.45).beginPath()
      .moveTo(x, top - 4).lineTo(x + 4, top).lineTo(x, top + 4).lineTo(x - 4, top)
      .closePath().strokePath();
  }

  nearest(farmer: Point): number {
    return this.closest?.nearest(farmer) ?? Infinity;
  }

  private remove(encounter: WoodsEncounter): void {
    const band = this.bands.get(encounter.habitat);
    if (band?.encounter !== encounter) return;
    if (this.marked?.encounter === encounter) this.clearMark();
    band.ground.end();
    this.bands.delete(encounter.habitat);
    this.cleared.set(encounter.habitat, this.period ?? encounter.period);
    if (this.closest === band.ground) this.closest = null;
  }

  endAttempt(): void {
    if (this.active) this.remove(this.active);
    this.active = null;
  }

  leave(): void {
    this.endAttempt();
    this.marked = null;
    this.marker = null;
    this.bands.clear(); // The scene destroys their sprites with the map layer.
    this.closest = null;
    this.period = null;
    this.setReached(false);
  }
}
