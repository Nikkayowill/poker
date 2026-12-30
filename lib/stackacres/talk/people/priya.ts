import { sold } from "../sold";
import { has, landlord, type Persona } from "../types";

export const PRIYA: Persona = {
  asks: { general: "What's on the menu?", needs: "Need ingredients?" },
  hello: {
    first: ["Oh, hi! I'm Priya. I'm planning a huge supper and I have a list. Do you want to see the list?", "Hello! You grow things? Perfect. I have questions."],
    regular: ["Hi! Perfect timing, I was just checking my list.", "Oh, hello! Don't tell me. You've got something good.", "Hey there! Walk with me, I'm tasting every stall."],
    again: ["Again! My list grew since I saw you.", "Hi, again! I've changed the menu twice."],
    away: ["There you are! I've been cooking the same three dishes. Tell me you've got new ingredients.", "Welcome back! Wait, did you hear? I'm hosting a supper."],
  },
  general: [
    { say: "I tried your {sold} at Iris's before I bought any. It's a rule. Then I bought some. That's the review.", when: sold("cooked", "larder") },
    { say: "You bought my house! I've a list of things that drip. It's a short list. Mostly it's lovely.", when: landlord },
    "I try every stall before I buy a thing. It's a rule.",
    "My list is longer than my arm. I measured.",
    "Lena keeps stealing my taste-tests. She says it's research.",
    "A supper isn't about the food. It's about who sits down together.",
    "I once made curry for forty people. Never again. Maybe again.",
    "Spices change everything. Everything.",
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
    { say: "I want to cook for the shelter one night. A big one. Maybe soon.", minTalks: 3 },
    { say: "You grow what I cook. We're basically a team.", minTalks: 6 },
  ],
  gatherings: {
    planting: "Spring supper! I've four new recipes and nobody can stop me.",
    river: "A picnic for twelve! There are only five of us. I planned for surprises.",
    harvest: "I made three dishes! Four. It got away from me. Try the one on the left.",
    longnight: "I made soup for forty. Forty-three came. It stretched. It always does.",
  },
  bye: ["Okay, off to the next stall!", "Bye! I'll save you a plate.", "Gotta shop. Gotta cook. Bye!", "See you at supper. Bring friends!"],
};
