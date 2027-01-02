import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import farm from "../../public/stackacres-td/areas/homestead/area.json";
import woods from "../../public/stackacres-td/areas/thicket/area.json";
import { WOODS_HABITATS } from "./deep-woods";
import { LAND_OBSTACLES } from "./land-clearing";
import { describe, expect, it } from "vitest";
import {
  GATHER_SOURCES,
  GUIDE_ITEM_IDS,
  businessesTaking,
  isObtainable,
  itemPurposeLine,
  resourceGuideEntry,
  resourceSources,
  resourceUses,
  whereToGet,
} from "./resource-guide";
import { CONTRACT_RUNGS } from "./contracts";
import { machineItemIcon } from "./machine-items";
import { RECIPE_CATALOGUE, RECIPE_IDS } from "./recipes";
import { FISH, FISH_SPECIES } from "./fishing";
import { DISH_IDS, INGREDIENTS } from "./restaurant-menu";
import { GREENHOUSE_BUILD_COST } from "./greenhouse";
import { groceryStockBin } from "./grocery-economy";
import { INSTITUTION_IDS } from "./institutions";
import { isLoungeMeal, loungeMealPrice } from "./lounge";
import { ALL_MACHINE_ITEM_IDS } from "./machine-items";
import { REVIVAL_STAGES } from "./revival";
import { SPRINKLER_DEFS } from "./sprinklers";

const AREAS_DIR = join(process.cwd(), "public/stackacres-td/areas");

function mapTags(): string[] {
  const tags: string[] = [];
  for (const dir of readdirSync(AREAS_DIR)) {
    const file = join(AREAS_DIR, dir, "area.json");
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/"tag":"([^"]+)"/g)) tags.push(match[1]);
  }
  return tags;
}

it("locates both machines and gives the recipe amounts even before the first bag of flour", () => {
  const { description } = resourceGuideEntry("flour");
  expect(description).toContain(`${RECIPE_CATALOGUE.flour.inputs[0].quantity} Wheat at the Feed Grinder in the Workshop`);
  expect(description).toContain(`${RECIPE_CATALOGUE.bread.inputs[0].quantity} Flour to the Oven in the House`);
});

it("shows how to cook every catch before buying an oven", () => {
  for (const fish of FISH_SPECIES) {
    expect(itemPurposeLine(fish), fish).toContain("Grill it");
    const grill = resourceUses(fish).find((use) => use.kind === "eat");
    expect(grill?.label).toContain("10 energy");
    expect(grill?.detail).toMatch(/stove.*free campfire.*Bag.*Homestead/);
  }
});

it("shows both bread sources, packed meals and snack ingredients", () => {
  const { uses, sources } = resourceGuideEntry("bread");
  expect(sources.some((source) => source.recipe === "bread")).toBe(true);
  expect(sources.some((source) => source.open && source.label.includes("Bakery for 40 Gold"))).toBe(true);
  expect(uses.some((use) => use.detail?.includes("Lunch Bag"))).toBe(true);
  expect(uses.some((use) => use.label.includes("Bread Bites"))).toBe(true);
  expect(resourceUses("meat").some((use) => use.label.includes("Seared Meat"))).toBe(true);
  for (const item of ["bread", "meat"] as const) {
    const sandwich = resourceUses(item).find((use) => use.label.includes("Meat Sandwich"));
    expect(sandwich?.detail).toContain("1 Meat + 1 Bread");
  }
});

it("sends every fish to the player booth after licensing", () => {
  const city = JSON.parse(readFileSync(join(AREAS_DIR, "city/area.json"), "utf8"));
  const door = (name: string) => city.exits.find((exit: { to: string }) => exit.to === name);
  expect(door("generalstore").x).toBeLessThan(door("elevator").x);
  expect(door("generalstore").y).toBeGreaterThan(city.height * city.tile / 2);
  expect(mapTags()).toContain("generalstore-counter");
  for (const fish of FISH_SPECIES) {
    const sale = resourceUses(fish).find((use) => use.kind === "sell");
    expect(sale?.detail, fish).toMatch(/Post Office.*booth.*Farmers’ Market/);
  }
});

describe("nothing is sellable but useless", () => {
  it("offers no sale for what the farm builds with, since nobody in town buys it", () => {
    for (const item of ["stone"] as const) {
      expect(resourceUses(item).some((use) => use.kind === "sell"), item).toBe(false);
    }
    expect(resourceUses("wood").some((use) => use.kind === "sell")).toBe(true);
    expect(resourceUses("stone").some((use) => use.label === "Load it on the town truck for 6 Gold each")).toBe(true);
  });

  it("says everything wood and stone are spent on, with what each takes", () => {
    const takes = (item: "wood" | "stone", label: string) => resourceUses(item).find((use) => use.label === label)?.detail;
    expect(takes("wood", "Make a Wooden Sprinkler")).toBe(`Takes ${SPRINKLER_DEFS.wooden.wood}`);
    expect(takes("stone", "Make a Wooden Sprinkler")).toBeUndefined();
    expect(takes("stone", "Make a Stone Sprinkler")).toBe(`Takes ${SPRINKLER_DEFS.stone.stone}`);
    expect(takes("wood", "Put up fence from your Bag")).toBe("Takes 2 a piece");
    expect(takes("stone", "Lay cobblestone from your Bag")).toBe("Takes 1 a piece");
    expect(takes("wood", "Make room for another animal")).toBe("Takes 5 to 15");
  });

  it("says the Greenhouse takes Flour and Cloth, and nothing else", () => {
    for (const item of ALL_MACHINE_ITEM_IDS) {
      const cost = (GREENHOUSE_BUILD_COST as Partial<Record<string, number>>)[item];
      const use = resourceUses(item).find(({ label }) => label === "Build the Greenhouse");
      expect(use?.detail, item).toBe(cost === undefined ? undefined : `Takes ${cost}`);
    }
  });

  it("counts every material the town's repairs take", () => {
    const costs = INSTITUTION_IDS.flatMap((id) => REVIVAL_STAGES[id].flatMap(({ cost }) => cost.materials));
    for (const item of new Set(costs.map((cost) => cost.item))) {
      const total = costs.filter((cost) => cost.item === item).reduce((sum, cost) => sum + cost.quantity, 0);
      const use = resourceUses(item).find(({ kind }) => kind === "repair");
      expect(use?.detail, item).toBe(`Takes ${total.toLocaleString()} in all`);
    }
  });

  it("names the player's own businesses for exactly the goods each one takes", () => {
    for (const item of ALL_MACHINE_ITEM_IDS) {
      const labels = resourceUses(item).filter(({ kind }) => kind === "business").map(({ label }) => label).join(" | ");
      expect(labels.includes("Restaurant or Bakery"), item).toBe(INGREDIENTS.includes(item));
      expect(labels.includes("your own Market"), item).toBe(groceryStockBin(item) !== null);
      expect(labels.includes("your own Lounge"), item).toBe(isLoungeMeal(item));
      if (isLoungeMeal(item)) expect(labels).toContain(`${loungeMealPrice(item).toLocaleString()} Gold`);
    }
  });

  it("lists every recipe that takes an item among that item's uses", () => {
    for (const id of RECIPE_IDS) {
      for (const input of RECIPE_CATALOGUE[id].inputs) {
        const recipes = resourceUses(input.item)
          .filter((use) => use.kind === "recipe")
          .map((use) => use.recipe);
        expect(recipes, `${input.item} -> ${id}`).toContain(id);
      }
    }
  });
});

describe("gathering sources match the maps", () => {
  const tags = mapTags();

  it("has trees on a map exactly when wood is open", () => {
    expect(tags.some((tag) => tag.startsWith("tree:"))).toBe(GATHER_SOURCES.wood.open);
  });

  it("has boulders to break exactly when stone is open", () => {
    const breakable = LAND_OBSTACLES.cropfields.some((obstacle) => obstacle.kind === "boulder");
    expect(breakable).toBe(GATHER_SOURCES.stone.open);
  });

  it("has a gate to inhabited Deep Woods exactly when hunting is open", () => {
    const gate = farm.exits.find((exit) => exit.to === "thicket");
    const connected = gate?.spawn.x === woods.spawn.x && gate.spawn.y === woods.spawn.y;
    expect(connected && Object.keys(WOODS_HABITATS).length > 0).toBe(GATHER_SOURCES.hunting.open);
  });
});

describe("nothing is required before its source is open", () => {
  it("follows a crafted item back to its raw inputs", () => {
    expect(resourceSources("cheese").every((source) => source.open)).toBe(true);
    expect(isObtainable("cheese")).toBe(true);
    expect(isObtainable("flour")).toBe(true);
    expect(isObtainable("wood")).toBe(true);
    expect(isObtainable("trout")).toBe(true);
  });
});

describe("dish icons", () => {
  it("gives every dish its own picture in each size", () => {
    expect(new Set(DISH_IDS.map(machineItemIcon)).size).toBe(DISH_IDS.length);
    for (const dish of DISH_IDS) {
      for (const size of [16, 24, 32]) expect(existsSync(`public/stackacres-td/icons/${machineItemIcon(dish).replace("ico-", "")}-${size}.png`), dish).toBe(true);
    }
  });
});

describe("where a town order's goods come from", () => {
  it("has a line for every good the town can ask for", () => {
    for (const item of new Set(CONTRACT_RUNGS.map((rung) => rung.item))) {
      expect(whereToGet(item), item).toMatch(/^[A-Z].+\.$/);
    }
  });

  it("points each fish to its shore in both the guide and the Supply Board hint", () => {
    for (const species of FISH_SPECIES) {
      const hint = whereToGet(species);
      expect(hint, species).toBe(`${resourceGuideEntry(species).sources[0].label}.`);
      expect(hint, species).toMatch(FISH[species].water === "lake"
        ? /from shore.*Homestead.*Far Field/
        : /from shore.*City.*harbour/);
    }
  });

  it("sends a new farmer to a bed for a crop and to the machine for a made good", () => {
    expect(whereToGet("tomato")).toBe("Grow it in a bed.");
    expect(whereToGet("stew")).toBe("Make it at the Stew Pot.");
  });
});

describe("itemPurposeLine", () => {
  it("only promises town orders for goods the board can ask for", () => {
    for (const item of GUIDE_ITEM_IDS) {
      expect(itemPurposeLine(item).includes("Town orders"), item).toBe(CONTRACT_RUNGS.some((rung) => rung.item === item));
    }
  });

  it("does not send finished goods to a recipe that does not exist", () => {
    for (const item of ["cheese", "cake", "bread", "biscuits", "salad", "coleslaw", "cured_pelt"] as const) {
      expect(itemPurposeLine(item), item).not.toContain("Goes into");
    }
    expect(itemPurposeLine("flour")).toBe("Goes into Cake, Bread, Biscuits and 3 more. Town orders ask for it.");
    expect(itemPurposeLine("bread")).toBe("Eat it for 20 energy. Town orders ask for it.");
  });
});

it("names each business that takes a good, and none that refuse it", () => {
  expect(businessesTaking("flour")).toEqual(["Restaurant and bakery fridges", "Market"]);
  expect(businessesTaking("bluegill")).toEqual(["Restaurant fridge"]);
  expect(businessesTaking("bread")).toEqual(["Market", "Lounge kitchen"]);
  expect(businessesTaking("wool")).toEqual([]);
});
