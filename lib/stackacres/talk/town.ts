/** What anyone in town can bring up: news that is true in this farmer's game right now. */

import { SUPPER_FROM, supperIn } from "../festival";
import { busPhaseAt } from "../supply-bus";
import { all, below, collecting, rainy, repairable, stage, type Line, type When } from "./types";

const truckDue: When = (c) => {
  const phase = busPhaseAt(c.day, c.hour);
  return phase.kind === "due" || phase.kind === "here";
};
const supperTomorrow: When = (c) => supperIn(c.day) === 1;
const supperToday: When = (c) => supperIn(c.day) === 0 && !c.rainy && c.hour < SUPPER_FROM;
const supperRainedOff: When = (c) => supperIn(c.day) === 0 && c.rainy;
const marketDay: When = (c) => ((Math.floor(c.day) % 7) + 7) % 7 === 6;

export const TOWN_NEWS: readonly Line[] = [
  { say: "The shelter's running on hope and donations. Hot meals off the Supply Board help a lot.", when: collecting("shelter") },
  { say: "Word is the shelter has had enough meals in to start repairs. Just needs Gold, wood and stone.", when: repairable("shelter") },
  { say: "Did you see the chapel? The shelter's got a proper roof now. You helped with that.", when: stage("shelter", 1) },
  { say: "The shelter's warm this year. Folks are sleeping inside instead of on the benches.", when: stage("shelter", 2) },
  { say: "The shelter's the best it's ever been. People talk about it in the next town over.", when: stage("shelter", 3) },
  { say: "The Market's been scraping by. Every fresh crop on the Supply Board keeps it going.", when: collecting("grocery") },
  { say: "Quinn says the Market's had enough deliveries for repairs. She's waiting on someone to pay for it.", when: repairable("grocery") },
  { say: "The Market got a fix-up. Shelves look proper now.", when: stage("grocery", 1) },
  { say: "The Market is busy every day now. Good busy.", when: stage("grocery", 2) },
  { say: "The Market's fully restored. Folks come in from up the road to shop there now.", when: stage("grocery", 3) },
  { say: "The old gym's still boarded up. Once the shelter's fixed, Kito wants it next.", when: all(below("gym", 1), stage("shelter", 1)) },
  { say: "The gym's open again. Kito's got half the town stretching.", when: stage("gym", 1) },
  { say: "The Fire and Police station could open, now the Market's sorted. It needs repairs first.", when: all(below("safety", 1), stage("grocery", 1)) },
  { say: "The Fire and Police station's up and running. Town feels safer at night.", when: stage("safety", 1) },
  { say: "The gym's fully restored. Weights and all.", when: stage("gym", 3) },
  { say: "The station's had more work done. The crew finally has room for their gear.", when: stage("safety", 2) },
  { say: "The Fire and Police station is fully restored. First time anyone remembers.", when: stage("safety", 3) },
  { say: "Supply Truck's due today. If it leaves short, the shelves go thin.", when: truckDue },
  { say: "Harvest supper in the square tomorrow evening. The whole town sits down together.", when: supperTomorrow },
  { say: "Harvest supper in the square tonight, from five. Bring nothing but yourself.", when: supperToday },
  { say: "Rain's put off the harvest supper. It'll keep till next year.", when: supperRainedOff },
  { say: "Market day. The whole square's out.", when: marketDay },
  { say: "Rain keeps the square quiet. Good day to fill a few orders, though.", when: rainy },
  "Somebody's always at the well. Best spot in town for news.",
  "The town posts what it needs on the Supply Board. There's one on your farm, and the Post Office has one too.",
];
