import { sold } from "../sold";
import { has, landlord, matterAt, not, rainy, stage, type Persona } from "../types";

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
    { say: "See that dent in the scoop? Dropped it the day I started.", when: (c) => c.talks >= 20 },
    { say: "Tilly writes her sevens with a bar through them now. Much easier on my end.", when: (c) => c.talks >= 40 },
    { say: "Got my first pay slip tucked in the ledger. Took me a week to earn a pair of boots.", when: (c) => c.talks >= 60 },
    { say: "Tested your {sold}. Dry, clean, honest. I've put it with the good stuff.", when: sold("grain") },
    { say: "You own my place now. Rent's fair. That's all I ask of anybody.", when: landlord },
    "Damp grain's a liar. Heavy today, rotten tomorrow.",
    "Tilly waves at every barge. Every one. I've started doing it too.",
    "Hank says his scale's true. It isn't.",
    "River's loud today. River's loud every day. Still.",
    "I don't mind quiet. I mind chatter. You're all right.",
    { say: "Took a sack of flour to the shelter. They tried to thank me. I left.", when: stage("shelter", 1) },
    { say: "Still take my tea in a tin mug. Had it on the barges.", minTalks: 2 },
    { say: "Dent in the mug's from a lock gate. Nearly took my thumb with it.", minTalks: 4 },
    { say: "Brother had a tin mug like mine. Knew his by the sugar in the bottom.", minTalks: 7 },
  ],
  needs: [
    { say: "That wheat? Dry. Good colour. You know what you're doing.", when: has("wheat") },
    { say: "Corn. Good. Keep it off the floor.", when: has("corn") },
    "Dry it, cover it, bring it. In that order.",
    "Don't sell all your wheat. Somebody has to bake with it.",
  ],
  story: [
    "Worked barges twenty years. Knees said stop. So I stopped.",
    { say: "I've a dog-eared book in my coat. It's poems. Tell nobody.", when: not(matterAt(1)) },
    { say: "My brother ran the scale before me. I keep it the way he had it.", minTalks: 3 },
    { say: "You never ask me to smile. Most do. I appreciate that.", minTalks: 6 },
  ],
  matter: {
    before: [
      "Hank's found my book. The poems. He's not said a word. That's worse.",
      "Wrote one myself. Eight lines. About the river. I've told nobody. Now I've told you.",
    ],
    asks: "Iris says she'd hang my poem in the shop window. No name on it. Do I let her?",
    advice: [
      {
        label: "Let people read it",
        answer: "Hm. No name on it, mind.",
        after: [
          "It's in the window. Folk stop. Tilly says whoever wrote it must be lovely. I said nothing.",
          "Hank read it out on the quay. The whole thing. Badly. Then he said, 'Good, that, Gus.' He knew all along.",
        ],
        since: "Wrote another. About grain. Harder than it sounds. It's going in the window.",
      },
      {
        label: "Keep it for yourself",
        answer: "Aye. Some things keep better in a coat.",
        after: [
          "Still in my coat. I read it of a morning, before the barges. Good way to start.",
          "Read it to Tilly in the end. Just her. She cried on my scale. Threw the reading out.",
        ],
        since: "Tilly asks for a new poem every week. I've a whole book going. Just for the quay.",
      },
    ],
  },
  known: {
    hello: ["Hm. You. I'd have saved you a stool if I had one.", "There you are. Scale's been dull company.", "Aye. Good. It's you."],
    home: "Hm. You're back. I counted barges till you were. Lot of barges.",
  },
  gatherings: {
    planting: "Plant deep. Eat well. That's all.",
    river: "River's low. Grain's good. I'll take it.",
    harvest: "Good harvest. Good supper. That's my speech.",
    longnight: "Cold night. Good company. Enough.",
  },
  bye: ["Hm. Mind the ropes.", "Right.", "Go on. Work to do.", "Aye. Come by again. If you like."],
};
