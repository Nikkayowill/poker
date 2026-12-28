/** What anyone in town can bring up: news that is true in this farmer's game right now. */

import { busPhaseAt } from "../supply-bus";
import { all, below, delivered, not, rainy, stage, type Line, type When } from "./types";

const truckDue: When = (c) => {
  const phase = busPhaseAt(c.day, c.hour);
  return phase.kind === "due" || phase.kind === "here";
};
const marketDay: When = (c) => ((Math.floor(c.day) % 7) + 7) % 7 === 6;

export const TOWN_NEWS: readonly Line[] = [
  { say: "The shelter's running on hope and donations. Hot meals off the Supply Board help a lot.", when: all(below("shelter", 1), not(delivered("shelter", 8))) },
  { say: "Word is the shelter has had enough meals in to start repairs. Just needs Gold, wood and stone.", when: all(below("shelter", 1), delivered("shelter", 8)) },
  { say: "Did you see the chapel? The shelter's got a proper roof now. You helped with that.", when: stage("shelter", 1) },
  { say: "The shelter's warm this year. Folks are sleeping inside instead of on the benches.", when: stage("shelter", 2) },
  { say: "The shelter's the best it's ever been. People talk about it in the next town over.", when: stage("shelter", 3) },
  { say: "The Market's been scraping by. Every fresh crop on the Supply Board keeps it going.", when: all(below("grocery", 1), not(delivered("grocery", 20))) },
  { say: "Quinn says the Market's had enough deliveries for repairs. She's waiting on someone to pay for it.", when: all(below("grocery", 1), delivered("grocery", 20)) },
  { say: "The Market got a fix-up. Shelves look proper now.", when: stage("grocery", 1) },
  { say: "The Market is busy every day now. Good busy.", when: stage("grocery", 2) },
  { say: "The old gym's still boarded up. Once the shelter's fixed, Kito wants it next.", when: all(below("gym", 1), stage("shelter", 1)) },
  { say: "The gym's open again. Kito's got half the town stretching.", when: stage("gym", 1) },
  { say: "The Fire and Police station could open, now the Market's sorted. It needs repairs first.", when: all(below("safety", 1), stage("grocery", 1)) },
  { say: "The Fire and Police station's up and running. Town feels safer at night.", when: stage("safety", 1) },
  { say: "Supply Truck's due today. If it leaves short, the shelves go thin.", when: truckDue },
  { say: "Market day. The whole square's out.", when: marketDay },
  { say: "Rain keeps the square quiet. Good day to fill a few orders, though.", when: rainy },
  "Somebody's always at the well. Best spot in town for news.",
  "The town posts what it needs on the Supply Board. It's the sign between your house and your barn, and the Post Office has one too.",
];
