import { sold } from "../sold";
import { advised, evening, has, heard, landlord, late, matterAt, morning, not, rainy, type Persona } from "../types";

export const LENA: Persona = {
  asks: { general: "Been to the bakery?", needs: "Need anything?" },
  hello: {
    first: ["Hi! I'm Lena. I can never walk past the bakery. It's a problem.", "Oh, a new face! Do you like bread? Say yes."],
    regular: [
      "Hi! Smell that? Bakery. I can't resist.", "Hello! Have you eaten? I have, twice.", "Oh, hi! I was just going to the bakery. Come?", { say: "Morning! First loaf's out. I may have had some.", when: morning },
      { say: "Oh, hi. I got up for a slice of toast. Now I'm wide awake.", when: late },
    ],
    again: [
      "Hi again! I went back to the bakery. Don't tell anyone.", "Oh. You again. I mean that happily.",
      { say: "Still up? I can smell toast on my sleeves.", when: late },
    ],
    away: ["There you are! I've been surviving on bread.", "You've been gone ages! Mateo made something new. Come on."],
  },
  general: [
    { say: "I like the end of the loaf. Olive saves it for me if I get there in time.", when: (c) => c.talks >= 20 },
    { say: "I had a whole list when I left home. All I can remember is cinnamon.", when: (c) => c.talks >= 40 },
    { say: "I got up early enough to see Olive start work once. Went straight back to bed.", when: (c) => c.talks >= 60 },
    { say: "Iris had your {sold} in! I bought some, then I went back and bought the rest!", when: sold("garden", "cooked") },
    { say: "You own my place! Does that mean you'll look at the oven? It only does bread. I'm not complaining.", when: landlord },
    { say: "Elsie has her own spot at the bakery now! I was first in line. I was the line.", when: heard("elsie", 4) },
    "Someone has to taste everything first. I volunteered.",
    "Spent half my wages on bread this week. Worth it.",
    "Olive and Mateo both bake. I refuse to choose a favourite.",
    "Priya and I are the town's two official tasters. We just never told anyone.",
    "Hot bread beats everything. I will not be argued with.",
    "I can tell a good crust by the sound it makes.",
    { say: "I got there just as Olive cut the first loaf. She knows I like the end.", when: morning },
    { say: "Yes, and I tucked the loaf under my coat. It's still warm against my ribs.", when: rainy },
    { say: "I was there at lunch. I've been picking crumbs out of my scarf ever since.", when: evening },
    { say: "I still look to see who buys my loaf. I try to do it from across the street.", when: advised(0) },
    { say: "On my days off I start my dough before breakfast. Elsie likes to see how far it's come.", when: advised(1) },
  ],
  needs: [
    { say: "Is that flour? The bakery will cry with joy.", when: has("flour", "eggs", "milk") },
    { say: "Cake? Cake! Do you want to see me forget my manners?", when: has("cake", "biscuits", "bread") },
    "Flour, eggs and milk keep the bakery running. Anything you bring helps me, indirectly.",
    "If the Market gets fixed up, there'll be even more bread. I'm rooting for it.",
  ],
  story: [
    "I came here for work and stayed for the bread. That's the whole story.",
    { say: "I can't bake at all. I just know a lot about eating.", when: not(matterAt(1)) },
    { say: "I'm learning though. Elsie is teaching me to fold dough. Slowly.", minTalks: 3 },
    { say: "You're easy to be around. Like a warm loaf.", minTalks: 6 },
  ],
  matter: {
    before: [
      "I'm going to bake a loaf! By myself! Elsie showed me how to fold, and she only sighed once!",
      "My first loaf came out. We're using it to hold the door open. Elsie says it has good structure.",
    ],
    asks: "I've made another. It's bread-shaped! Do I take it to Olive and Mateo, or try once more first?",
    advice: [
      {
        label: "Take it to them",
        answer: "Okay. Okay! If you hear screaming, that's me. Or them.",
        after: [
          "Olive ate a whole slice and said nothing. Then she handed me her spare apron. I had to go outside.",
          "Mateo put my loaf at the end of the counter. Somebody bought it. A stranger! With money!",
        ],
        since: "There's a loaf of mine at the bakery once a week now. If nobody buys it, I do. Mostly somebody does!",
      },
      {
        label: "Try once more",
        answer: "One more. You're right. Nobody should have to taste this one. I've tasted this one.",
        after: [
          "The next one ROSE. I sat on the floor and watched it like a play.",
          "I took it to them still warm. Olive tapped the bottom, listened, and nodded. I know what that nod costs.",
        ],
        since: "I bake on my day off now. I still can't walk past the bakery. That was never going to change.",
      },
    ],
  },
  known: {
    hello: ["You! I saved you the crust! Then I ate it! I meant well!", "Hi! I was hoping it was you. You never judge my lunch.", "Oh, good. I've been wanting to say 'bread' to someone who'd understand."],
    home: "You're back! I kept you a roll! That was days ago! Please don't eat it!",
  },
  gatherings: {
    planting: "There's herb bread. HERB bread. Spring is my favourite now.",
    river: "Fried fish in a bread roll. Whoever thought of it should be mayor.",
    harvest: "I've had the bread. And the other bread. I'm pacing myself. I'm not.",
    longnight: "Hot bread in cold hands. I may never go indoors again.",
  },
  bye: ["Bye! I'm off to the bakery. Again.", "See you! Save me a crust.", "Gotta run. Bread waits for no one.", "Later! Come by when it's fresh."],
};
