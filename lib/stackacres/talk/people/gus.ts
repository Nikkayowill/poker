import { sold } from "../sold";
import { has, landlord, rainy, stage, type Persona } from "../types";

/** Gus weighs and buys grain. */
export const GUS: Persona = {
  asks: { general: "How's the quay?", needs: "How's grain?" },
  hello: {
    first: ["Gus. Grain. I weigh it fair. That's all you need to know about me."],
    regular: ["Hm. Farmer.", "You. Good. Stand upwind, it's dusty.", "Aye. Still standing, then.", { say: "Rain. Keep your grain covered. I mean it.", when: rainy }],
    again: ["Again? I've not moved. You have.", "Hm. Twice. All right."],
    away: ["Hm. Thought the river had you.", "You've been gone. Didn't like it. Don't repeat that."],
  },
  general: [
    { say: "Tested your {sold}. Dry, clean, honest. I've put it with the good stuff.", when: sold("grain") },
    { say: "You own my place now. Rent's fair. That's all I ask of anybody.", when: landlord },
    "Damp grain's a liar. Heavy today, rotten tomorrow.",
    "Tilly waves at every barge. Every one. I've started doing it too.",
    "Hank says his scale's true. It isn't.",
    "River's loud today. River's loud every day. Still.",
    "I don't mind quiet. I mind chatter. You're all right.",
    { say: "Took a sack of flour to the shelter. They tried to thank me. I left.", when: stage("shelter", 1) },
  ],
  needs: [
    { say: "That wheat? Dry. Good colour. You know what you're doing.", when: has("wheat") },
    { say: "Corn. Good. Keep it off the floor.", when: has("corn") },
    "Dry it, cover it, bring it. In that order.",
    "Don't sell all your wheat. Somebody has to bake with it.",
  ],
  story: [
    "Worked barges twenty years. Knees said stop. So I stopped.",
    "I've a dog-eared book in my coat. It's poems. Tell nobody.",
    { say: "My brother ran the scale before me. I keep it the way he had it.", minTalks: 3 },
    { say: "You never ask me to smile. Most do. I appreciate that.", minTalks: 6 },
  ],
  gatherings: {
    planting: "Plant deep. Eat well. That's all.",
    river: "River's low. Grain's good. I'll take it.",
    harvest: "Good harvest. Good supper. That's my speech.",
    longnight: "Cold night. Good company. Enough.",
  },
  bye: ["Hm. Mind the ropes.", "Right.", "Go on. Work to do.", "Aye. Come by again. If you like."],
};
