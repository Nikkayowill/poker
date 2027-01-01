import { collecting, evening, has, late, morning, practised, rainy, stage, type Persona } from "../types";

/** Cora sells seed. Buying it is always the first choice on her card. */
export const CORA: Persona = {
  asks: { general: "How's the stall?", needs: "What's worth planting?" },
  hello: {
    first: ["Hello, new face. I'm Cora. Seed's my trade. Ask me anything about it, twice if you like."],
    regular: ["Hello, love. What are we growing?", "There's my farmer. Hands dirty? Good.", "Hello, you. I was just bagging wheat.", { say: "Morning. Best hour for planting, this.", when: morning }, { say: "Rain. Free watering. Lovely, isn't it?", when: rainy }, { say: "Evening. I'm counting packets. Come and distract me.", when: evening }, { say: "You're out late. So am I, I suppose.", when: late }],
    again: ["Back already? Something come up, or nothing come up?", "Twice in a day. You'll be wanting a stool."],
    away: ["There you are. I was starting to wonder who'd plant all this.", "Been a while. Seed keeps. Friends worry."],
  },
  general: [
    { say: "When I was little I put a bean in each of Dad's shoes. He found one.", when: (c) => c.talks >= 20 },
    { say: "I miss getting seed orders in the mail. You'd get a little note with them.", when: (c) => c.talks >= 40 },
    { say: "Got a letter from a woman who grew my beans three towns over. She sent me some back.", when: (c) => c.talks >= 60 },
    { say: "You don't ask me which way up the seed goes any more. I'm proud. And a little sad.", when: practised("farming", 3) },
    "I like the small packets best. You can't tell what's in them till spring.",
    "People buy seed the way they buy hope. In a hurry.",
    "Mabel remembers this stall when it was a handcart. So does my back.",
    "Luis tries to pay me in peppers. I let him.",
    "I write the planting date on every packet. Nobody reads it. I do it anyway.",
    { say: "There are herbs in the shelter window now. I may have left some seed on the sill.", when: stage("shelter", 1) },
    { say: "Luis brought me a pepper so big I had to take it home in my hat.", minTalks: 2 },
    { say: "Found another pepper seed in the brim of my hat. Here, feel.", minTalks: 4 },
    { say: "Luis saw me in my straw hat and asked how the peppers were coming along.", minTalks: 7 },
  ],
  needs: [
    { say: "Wheat already? Then you want something fussier. Give yourself a challenge.", when: has("wheat") },
    { say: "The Market runs on fresh crops. Grow a bit of everything and the Supply Board will want it.", when: collecting("grocery") },
    "Wheat forgives you. Start there if you're tired.",
    "Plant what suits the season. The label on the seed says how it'll do.",
    "Don't plant the whole bag at once. Leave yourself something for tomorrow.",
  ],
  story: [
    "My mother saved seed in old tea tins. I still have the tins.",
    "I tried farming. I was good at the first week.",
    { say: "Selling seed means you never see how it turns out. Unless somebody comes back and tells you.", minTalks: 3 },
    { say: "You come back and tell me. You've no idea how much I like that.", minTalks: 6 },
  ],
  matter: {
    before: [
      "There's one seed left in my mother's oldest tin, love. No label. She labelled everything.",
      "I showed Luis the seed. He rolled it in his fingers and went quiet. He's never seen one like it. LUIS.",
    ],
    asks: "One seed, love, and no second go. Do I plant it, or keep it safe in the tin?",
    advice: [
      {
        label: "Plant it",
        answer: "It's what they're for. I say so to everyone else often enough.",
        after: [
          "It's up! Two leaves! I've told nobody but you and Luis, and he's been round four times!",
          "It flowered, love. Blue. I know that blue. It grew by our back door when I was small, and I'd clean forgotten.",
        ],
        since: "I've saved nine seeds off my mother's blue flower. I labelled the tin, love. I put both our names on it.",
      },
      {
        label: "Keep it safe",
        answer: "Not yet, then. A seed's a patient thing. So was she.",
        after: [
          "I've put the tin where I can see it. I caught myself telling it about the day's takings.",
          "I looked under the paper in the tin, love. She'd written on it. 'For when you've a garden.'",
        ],
        since: "I've been looking at a bit of ground, love. When it's ready, my mother's seed goes in. Not before.",
      },
    ],
  },
  known: {
    hello: ["There's my favourite pair of muddy boots.", "Hello, love. I was just about to miss you.", "Oh, it's you. Good. I can stop being polite."],
    home: "Oh, love. You're back. I kept a packet by for you. It's only wheat. I just wanted to have kept something.",
  },
  gatherings: {
    planting: "My best day of the year! Everybody wants seed and nobody haggles!",
    river: "Nobody buys seed on river day. I shut the stall and put my feet in.",
    harvest: "Every seed I sold this year is somebody's supper now. Look at it all!",
    longnight: "The seed's all sorted and waiting. Tomorrow it's spring and I'm busy again. Lovely.",
  },
  bye: ["Go on, get it in the ground.", "Mind the frost. And yourself.", "Off you go, love. Grow me something.", "Come and tell me how it does."],
};
