import { sold } from "../sold";
import { advised, has, landlord, late, matterAt, morning, not, rainy, type Persona } from "../types";

export const PRIYA: Persona = {
  asks: { general: "What's on the menu?", needs: "Need ingredients?" },
  hello: {
    first: ["Oh, hi! I'm Priya. I'm planning a huge supper and I have a list. Do you want to see the list?", "Hello! You grow things? Perfect. I have questions."],
    regular: ["Hi! Perfect timing, I was just checking my list.", "Oh, hello! Don't tell me. You've got something good.", "Hey there! Walk with me, I'm tasting every stall."],
    again: ["Again! My list grew since I saw you.", "Hi, again! I've changed the menu twice."],
    away: ["There you are! I've been cooking the same three dishes. Tell me you've got new ingredients.", "Welcome back! Wait, did you hear? I'm hosting a supper."],
  },
  general: [
    { say: "I've been borrowing chairs from Sam. He wants to know how big my kitchen is.", when: (c) => c.talks >= 20 },
    { say: "I put names on the bottoms of the chairs so everybody gets their own back.", when: (c) => c.talks >= 40 },
    { say: "Sam's got one of my chairs at the inn. I know because I sat down and it wobbled.", when: (c) => c.talks >= 60 },
    { say: "I tried your {sold} at Iris's before I bought any. It's a rule. Then I bought some. That's the review.", when: sold("cooked", "larder") },
    { say: "You bought my house! I've a list of things that drip. It's a short list. Mostly it's lovely.", when: landlord },
    "I try every stall before I buy a thing. It's a rule.",
    "My list is longer than my arm. I measured.",
    "Lena keeps stealing my taste-tests. She says it's research.",
    "A supper isn't about the food. It's about who sits down together.",
    "I once made curry for forty people. Never again. Maybe again.",
    "Spices change everything. Everything.",
    { say: "Potatoes for breakfast. I like them thin so the edges curl up.", when: morning },
    { say: "Dumplings, I think. I always want them when it rains.", when: rainy },
    { say: "Just toast at this hour. With the last of the curry on it.", when: late },
    { say: "How ripe are those tomatoes? I want the ones you have to eat over the sink.", when: has("tomato"), minTalks: 10 },
    { say: "I'm doing those onions you can smell halfway down the street. Come sit by me when we eat.", minTalks: 12 },
    { say: "Yusuf's soaking the big pot for me. The rice caught a bit at the bottom.", when: advised(0), minTalks: 12 },
    { say: "Three people brought beans to supper. I got all three recipes!", when: advised(1), minTalks: 12 },
  ],
  needs: [
    { say: "Peppers! Real ones! Come, I need them for tonight.", when: has("pepper", "bell_pepper", "tomato") },
    { say: "Is that fish? Hold that, I'm planning a menu around it.", when: has("trout", "catfish", "bluegill") },
    { say: "Eggs and milk and flour. Every good supper starts with those.", when: has("eggs", "milk", "flour") },
    "I need fresh vegetables for tonight. Tomatoes, peppers, anything green.",
    "Anything that sells out fast at the stalls, bring me first.",
  ],
  story: [
    "I learned to cook watching my aunt. She never measured anything.",
    "I'm always planning the next supper. It's my favourite part of any day.",
    { say: "I want to cook for the shelter one night. A big one. Maybe soon.", minTalks: 3, when: not(matterAt(1)) },
    { say: "You grow what I cook. We're basically a team.", minTalks: 6 },
    { say: "My aunt used to tip the spices into my palm so I'd know how much a pinch was.", minTalks: 10 },
    { say: "I still ring my aunt halfway through a curry. Sometimes I just want to hear who's in her kitchen.", minTalks: 16 },
  ],
  matter: {
    before: [
      "I'm doing it. A big supper for the shelter! One night, everybody sits down! I've a list. It's four pages.",
      "Elsie's checking the numbers for my supper. She says I've planned for two hundred. There are forty chairs.",
    ],
    asks: "I can't settle the menu for the shelter supper! One huge pot that everyone shares, or lots of little dishes?",
    advice: [
      {
        label: "One big pot",
        answer: "One pot. Everyone eating the same thing. Oh, that's it. That's the whole idea.",
        after: [
          "We did it! One pot! Nobody asked who'd paid for what! They just passed the bread!",
          "Yusuf scraped the pot and asked when the next one is. I hadn't said there was a next one. There's a next one!",
        ],
        since: "The shelter supper's a regular thing now! One pot, everybody round it. The list is down to one page!",
      },
      {
        label: "Lots of dishes",
        answer: "Lots! Yes! I'll need every spoon in town!",
        after: [
          "Nineteen dishes! A man who hasn't said a word in weeks asked me how I did the beans!",
          "People have started bringing THEIR dishes. I've a list of other people's recipes now. It's my favourite list.",
        ],
        since: "Another shelter supper soon! I'm bringing two dishes. Everybody else is bringing the other twenty!",
      },
    ],
  },
  known: {
    hello: ["It's you! You're on my list! Under 'people I hope I bump into'!", "Hi! Taste this. No, you have to. You're the one I trust.", "Oh, perfect! I've been cooking for you in my head all morning!"],
    home: "You're home! I set you a place at every supper! Nobody was allowed to sit in it! Sit!",
  },
  gatherings: {
    planting: "Spring supper! I've four new recipes and nobody can stop me.",
    river: "A picnic for twelve! There are only five of us. I planned for surprises.",
    harvest: "I made three dishes! Four. It got away from me. Try the one on the left.",
    longnight: "I made soup for forty. Forty-three came. It stretched. It always does.",
  },
  bye: ["Okay, off to the next stall!", "Bye! I'll save you a plate.", "Gotta shop. Gotta cook. Bye!", "See you at supper. Bring friends!"],
};
