import { below, evening, has, stage, type Persona } from "../types";

/** Rhea: community beat officer. Calm, direct, steady. Listens first. */
export const RHEA: Persona = {
  asks: { general: "How's your beat?", story: "Why this job?" },
  hello: {
    first: ["Hey. I'm Rhea. I walk the beat. If you ever need anything, find me.", "You must be the farmer. Welcome. Everything alright out here?"],
    regular: ["Hey. Everything alright?", "Farmer. Good to see you out.", "Hi there. Just walking my beat.", "You doing okay? Good.", { say: "Evening. Almost end of shift.", when: evening }],
    again: ["Back again. All good?", "Seems we keep crossing paths. Fine by me."],
    away: ["Haven't seen you in a few days. Doing okay?", "There you are. Been wondering."],
  },
  general: [
    "Quiet docks are happy docks.",
    "Vince checks the wiring. I check the people.",
    "Most of this job is listening.",
    "Ada used to glare at me. Now she nods. Progress.",
    "I check the benches every round. Just in case.",
    "Rolls from the bakery at end of shift. The shelter gets them.",
  ],
  needs: [
    { say: "Is that stew? Hot stew after a cold round. Nothing better.", when: has("stew") },
    { say: "Biscuits? Mateo's rolls are usually how I end my day. Those'd do too.", when: has("biscuits", "bread", "cake") },
    { say: "Shelter first. Safe beds make a safe town.", when: below("shelter", 2) },
    { say: "The station can open once the grocery's repaired. I'm ready when it is.", when: below("safety", 1) },
    { say: "The station's open. We can actually help people now. Thank you.", when: stage("safety", 1) },
    "Hot meals on the board feed the shelter. That keeps people off the benches.",
    "If you see someone struggling, come find me.",
  ],
  story: [
    "I grew up two streets over. Took the badge to look out for folks.",
    "Tickets don't help anyone sleep. Beds do.",
    { say: "People expect a cop to push them out. I'd rather connect them to a bed.", minTalks: 3 },
    { say: "You make my job easier. When people have food and warmth, trouble drops.", minTalks: 6 },
  ],
  gift: ["For me? You didn't have to. Let me see.", "Thanks. Let's see what you've got."],
  bye: ["Alright. Back on my rounds.", "Stay safe out there.", "Holler if you need me.", "Take care, farmer."],
};
