import type Phaser from "phaser4";
import { WOODS_HABITATS, WOODS_HABITAT_IDS, woodsEncounterIsCurrent, woodsPeriod, woodsQuarry, type WoodsEncounter, type WoodsHabitat } from "@/lib/stackacres/deep-woods";
import type { Grid, Point } from "@/lib/stackacres-td/movement";
import { approachOf } from "@/lib/stackacres/hunt-band";
import type { HuntPick } from "@/lib/stackacres/hunt-shot";
import type { HuntingWeapon } from "@/lib/stackacres/hunting";
import { stalkSound } from "@/lib/audio/stackacres-sfx";
import { HuntGround } from "./hunt-ground";

export interface WoodsPick {
  encounter: WoodsEncounter;
  pick: HuntPick;
}

interface OccupiedHabitat {
  encounter: WoodsEncounter;
  ground: HuntGround;
}

/** Ambient bands belong to the map. The farm only opens a paid attempt when a player raises a weapon. */
export class DeepWoods {
  private readonly bands = new Map<WoodsHabitat, OccupiedHabitat>();
  private readonly cleared = new Map<WoodsHabitat, number>();
  private period: number | null = null;
  private reached = false;
  private closest: HuntGround | null = null;
  active: WoodsEncounter | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
    private readonly onLost: (charged: boolean) => void,
    private readonly onReach: (inReach: boolean) => void,
    private readonly onFled: NonNullable<Parameters<typeof HuntGround.inHabitat>[4]["onFled"]>,
  ) {}

  update(grid: Grid, farmer: Point, time: number, delta: number, speed: number, farmMs: number, hour: number, rainy: boolean, reduced: boolean, weapon?: HuntingWeapon): void {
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
        ground.end();
        this.bands.delete(habitat);
        this.populate(grid, { habitat, period }, rainy);
        continue;
      }
      if (distance >= closestDistance) continue;
      closestDistance = distance;
      this.closest = ground;
    }
    for (const { ground } of this.bands.values()) ground.update(time, delta, farmer, speed, hour, reduced, ground === this.closest);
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
    let best: WoodsPick | null = null;
    let closest = Infinity;
    for (const { encounter, ground } of this.bands.values()) {
      if (this.active ? this.active !== encounter : !woodsEncounterIsCurrent(encounter, farmMs)) continue;
      const animal = at ? ground.hit(at, farmer, weapon) : ground.inSight(farmer, weapon);
      if (!animal) continue;
      const distance = at ? Math.hypot(animal.x - at.x, animal.y - 12 - at.y) : Math.hypot(animal.x - farmer.x, animal.y - farmer.y);
      if (distance >= closest) continue;
      closest = distance;
      best = { encounter, pick: { antlers: animal.antlers, young: animal.young, stalk: ground.score(animal, farmer), approach: approachOf(animal, farmer) } };
    }
    return best;
  }

  has(encounter: WoodsEncounter): boolean {
    const band = this.bands.get(encounter.habitat);
    return band?.encounter === encounter && band.ground.band.phase === "feeding";
  }

  nearest(farmer: Point): number {
    return this.closest?.nearest(farmer) ?? Infinity;
  }

  private remove(encounter: WoodsEncounter): void {
    const band = this.bands.get(encounter.habitat);
    if (band?.encounter !== encounter) return;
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
    this.bands.clear(); // The scene destroys their sprites with the map layer.
    this.closest = null;
    this.period = null;
    this.setReached(false);
  }
}
