import { below, has, morning, stage, type Persona } from "../types";

/** Ray: the farm's old hand, from Preston, Nova Scotia. Few words at work, dry and plain, funnier when he's easy. */
export const RAY: Persona = {
  asks: { general: "How's the farm, Ray?", story: "Tell me about Preston" },
  hello: {
    first: ["Mm. There you are.", "Morning. You found the place."],
    regular: ["Mm. Chores done?", "Good to see you.", { say: "Early. Good. Sun's not high yet.", when: morning }, "You look like you've been working. Good."],
    again: ["Mm. Back already.", "Forget something?"],
    away: ["Been a few days. Farm noticed.", "Mm. Thought you'd got lost."],
  },
  general: [
    "Hay's in. Good week.",
    "Always one more job.",
    "Sunday I sing in the choir. Umar sings tenor. I'm the bass. Somebody has to be.",
    "Dev knows soil. We argue about it. Best part of my week.",
    "Vince and I talk engines. It's mostly nodding.",
    "The old place looks better than it has in years. Don't tell it I said so.",
  ],
  needs: [
    { say: "Is that stew? Hold it there. I'll take it off your hands.", when: has("stew", "meat_pie", "venison_stew", "fish_chowder") },
    { say: "Milk. Good. Beats anything out of a can.", when: has("milk", "eggs", "bread", "biscuits") },
    { say: "Town needs hot meals and wood and stone. Same as always. You've been good about it.", when: stage("shelter", 1) },
    { say: "Shelter's the thing. Hot meals on the Supply Board, then repairs. Start there.", when: below("shelter", 1) },
    "Keep the beds watered. The rest follows.",
  ],
  story: [
    "Grew up in Preston, Nova Scotia. Animals, a garden, a lot of weather.",
    "We sold what we raised. Honest living. Never rich. Never hungry.",
    { say: "Raised steers and hens as a boy. My father taught me one rule. Feed them before you feed yourself.", minTalks: 3 },
    { say: "I'm older now. Rely on you more than I let on.", minTalks: 5 },
    { say: "Funny thing. Seeing the farm feed neighbours again. It's what I wanted.", minTalks: 8 },
  ],
  gift: ["Hm. For me? Let's have a look.", "You didn't have to. Mm. Show me."],
  bye: ["Mm. Back to it.", "Good talk. Don't be late for supper.", "Right. See you tomorrow.", "Mind the weather."],
};
