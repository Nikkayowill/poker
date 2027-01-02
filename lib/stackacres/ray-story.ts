import { animalRoom } from "./barn";
import { LIVES } from "./bloodlines";
import { EMPIRE_BUILDINGS } from "./empire-buildings";
import type { FirstDaysState } from "./first-days";
import { DOCK_GOAL, RAY_GOAL } from "./goal";
import type { StackAcresInventory } from "./inventory";
import { STACKACRES_YIELDS, STRAW_PER_WHEAT_BED } from "./items";
import { stackacresStockPrice } from "./market";
import type { RayHenStage } from "./ray-hen";
import { RECIPE_CATALOGUE } from "./recipes";

export const RAY_LESSONS = ["fish", "timber", "hunt", "barn", "bread"] as const;
export type RayLesson = typeof RAY_LESSONS[number];

const cost = EMPIRE_BUILDINGS.coop;
const need = (item: "wood" | "straw") => cost.materials.find(row => row.item === item)!.quantity;
const flour = RECIPE_CATALOGUE.flour;
const bread = RECIPE_CATALOGUE.bread;
const number = (n: number) => n.toLocaleString("en-US");

export const RAY_LESSON_BOOK: Record<RayLesson, { label: string; text: string; why: string; reply: string }> = {
  fish: {
    label: "Supper at the dock", reply: "Fish later",
    text: "While those roots grow, let’s see what’s biting. Pick Rod at the dock. Hold to cast, release, then keep the bar on the fish.",
    why: "You can cast without bait. Radishes improve your odds. Cook your catch over a fire or sell it at your market booth for coop money.",
  },
  timber: {
    label: "The first post", reply: "I know the axe",
    text: "See that old coop? I wouldn’t put a bird in there. Pick a tree in the yard. Keep swinging at the same trunk till it falls.",
    why: `Use Hand or Smart on a tree. The last swing gives extra Wood. Save ${need("wood")} for a new coop and more for the fence. Trees grow back.`,
  },
  hunt: {
    label: "A trail in the woods", reply: "Maybe later",
    text: "See those tracks? I used to come home with supper as well as firewood. Want to try a practice shot?",
    why: "Practice is free. The General Store sells bows and big game tags. In the Far Field, open Hunt and choose Track game. Small game needs no tag. A clean shot can bring home meat or pelts.",
  },
  barn: {
    label: "A trip to the Sale Barn", reply: "What about feed?",
    text: `Take the west road to town. At the Sale Barn, look under Livestock. A hen costs ${number(stackacresStockPrice("hen"))} Gold to keep. Let’s get her a home before we spend that.`,
    why: `Rent for one batch or buy to keep. A kept hen can give at least ${LIVES.hen.batches} batches, with ${STACKACRES_YIELDS.hen.quantity} eggs in a regular batch. Sheep give wool and cows give milk. Budget for feed too.`,
  },
  bread: {
    label: "Who eats the wheat?", reply: "I’ll save her some",
    text: `Hens eat whole Wheat from your hand. Save one. Put ${flour.inputs[0].quantity} more through the Feed Grinder and we can both have bread.`,
    why: `Put up a Workshop from Bag → Build & arrange. Build the Feed Grinder there, choose Flour and turn the handle four times. Bake the Flour in the house Oven for ${bread.output.quantity} loaves. Corn makes Cattle Feed instead. Wheat also gives ${STRAW_PER_WHEAT_BED} Straw per bed for the roof.`,
  },
};

export interface RayStoryStep {
  id: string;
  label: string;
  text: string;
  why: string;
  lesson?: RayLesson;
  reply?: string;
  place?: { tag: string; name: string };
}

interface Farm {
  stage: RayHenStage;
  coop: { state: "stored" | "placed" | "unbuilt"; missing: string | null };
  inventory: StackAcresInventory;
  gold: number;
  wheatSeed: number;
  growing: number;
  fish: boolean;
  hunted: boolean;
  baked: boolean;
  hens: number;
  extra: number;
  hasBarn: boolean;
}

const ray = { tag: RAY_GOAL, name: "Ray" };
const cora = { tag: "stall:2", name: "Farmers’ Market" };
const lesson = (id: RayLesson, place?: RayStoryStep["place"]): RayStoryStep =>
  ({ id: `ray-${id}`, lesson: id, ...RAY_LESSON_BOOK[id], place });

/** The side trips teach ways to make a living. They never gate a ready home or a gift. */
export function rayStory(state: FirstDaysState | null, farm: Farm): RayStoryStep | null {
  if (!state || farm.stage === "given" || state.hidden || state.rayRest) return null;
  const { coop, inventory, stage } = farm;
  const wheat = inventory.wheat ?? 0;
  const wood = inventory.wood ?? 0;
  const straw = inventory.straw ?? 0;
  const learned = new Set(state.rayLessons);
  if (coop.state === "placed") {
    if (coop.missing) return {
      id: "ray-fence", label: "A safe run", text: "That roof’ll keep the rain off. Now see those gaps along the sides? A fox will see them too.",
      why: coop.missing,
    };
    if (stage === "home") return {
      id: "ray-favour", label: "One last favour", text: "That’s a fine little place. Could you do me one more favour? Come talk to me.", place: ray,
      why: "Speak to Ray on the Homestead now that the coop and its run are ready.",
    };
    if (farm.hens >= animalRoom(farm.extra, farm.hasBarn)) return {
      id: "ray-room", label: "Room for one more", text: "You’re full up. I’ll look after her till there’s a little more room.",
      why: "Make room for one more hen before returning to Ray. A rented hen leaves after her batch.",
    };
    if (wheat < 1) return {
      id: "ray-supper", label: "A handful of wheat", text: "One of my girls hangs back at feeding time. Will you bring me one Wheat? I’d like her to know your hand.",
      why: "Keep it whole for her. Harvest Wheat from a bed or buy seed from Cora in town. No watering needed.",
      place: farm.growing || farm.wheatSeed ? undefined : cora,
    };
    return {
      id: "ray-offer", label: "Back to Ray", text: "There’s the grain. Come over here a minute. Hold your palm out flat, just like this.", place: ray,
      why: "Talk to Ray with one Wheat in your bag. He wants you to meet someone.",
    };
  }
  if (coop.state === "stored") return {
    id: "ray-stored", label: "Put the coop back", text: "Let’s find a patch where she can scratch in the sunshine.",
    why: "Choose the stored Chicken Coop in Bag → Build & arrange. Leave room for four pieces of fence against the sides.",
  };
  if (!state.done.includes("water") && !state.done.includes("pick")) return null;
  if (!learned.has("fish") && !farm.fish) return lesson("fish", { tag: DOCK_GOAL, name: "Dock" });
  if (!learned.has("timber") && wood < need("wood")) {
    const timber = lesson("timber");
    return farm.fish ? { ...timber, text: "There’s supper. Now, that old coop needs replacing. Pick a tree in the yard. Keep swinging at the same trunk till it falls." } : timber;
  }
  if (!learned.has("hunt") && !farm.hunted) {
    const hunt = lesson("hunt");
    return wood > 0 ? { ...hunt, text: "Keep the straight pieces for the coop. See those tracks by the stump? Want to try a practice shot?" } : hunt;
  }
  if (!learned.has("barn")) return lesson("barn", { tag: "salebarn", name: "Sale Barn" });
  if (straw < need("straw")) {
    const beds = Math.ceil((need("straw") - straw) / STRAW_PER_WHEAT_BED);
    if ((farm.growing || wheat) && !learned.has("bread") && !farm.baked) return lesson("bread");
    return {
      id: "ray-straw", label: "Straw for the roof",
      text: farm.growing >= beds ? "Those stalks will thatch our roof. While we wait, we can fish or work on the timber." :
        farm.wheatSeed ? "Sow Wheat in a dug bed. You can leave the can by the well for this crop." :
        "Cora sells Wheat seed at the market. Everyone thinks of the grain. It’s the stalks I want for our roof.",
      why: `${straw} of ${need("straw")} Straw. Harvest ${beds} more Wheat ${beds === 1 ? "bed" : "beds"}. You have ${farm.growing} planted and ${farm.wheatSeed} seeds. Wheat grows over several mornings without watering.`,
      place: farm.wheatSeed || farm.growing >= beds ? undefined : cora,
    };
  }
  if (!learned.has("bread") && !farm.baked) return lesson("bread");
  const short = Math.max(0, cost.gold - farm.gold);
  return {
    id: "ray-coop", label: "A home for hens",
    text: wood < need("wood") ? `We’re ${need("wood") - wood} Wood short. Let’s take the axe back out.` :
      short ? `We need ${number(short)} more Gold. Sell a catch or a crop at your booth, or take a job on the Farm Board.` :
        "We’ve got the lot. Open Bag → Build & arrange and pick Chicken Coop. Leave room for a fence along the sides.",
    why: `Chicken Coop · ${wood}/${need("wood")} Wood · ${straw}/${need("straw")} Straw · ${number(farm.gold)}/${number(cost.gold)} Gold. Place it on clear ground, then fence the run.`,
  };
}
