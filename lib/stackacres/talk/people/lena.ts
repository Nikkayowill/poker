import { sold } from "../sold";
import { has, heard, landlord, morning, type Persona } from "../types";

export const LENA: Persona = {
  asks: { general: "Been to the bakery?", needs: "Need anything?" },
  hello: {
    first: ["Hi! I'm Lena. I can never walk past the bakery. It's a problem.", "Oh, a new face! Do you like bread? Say yes."],
    regular: ["Hi! Smell that? Bakery. I can't resist.", "Hello! Have you eaten? I have, twice.", "Oh, hi! I was just going to the bakery. Come?", { say: "Morning! First loaf's out. I may have had some.", when: morning }],
    again: ["Hi again! I went back to the bakery. Don't tell anyone.", "Oh. You again. I mean that happily."],
    away: ["There you are! I've been surviving on bread.", "You've been gone ages! Mateo made something new. Come on."],
  },
  general: [
    { say: "Iris had your {sold} in! I bought some, then I went back and bought the rest!", when: sold("garden", "cooked") },
    { say: "You own my place! Does that mean you'll look at the oven? It only does bread. I'm not complaining.", when: landlord },
    { say: "Elsie has her own spot at the bakery now! I was first in line. I was the line.", when: heard("elsie", 4) },
    "Someone has to taste everything first. I volunteered.",
    "Spent half my wages on bread this week. Worth it.",
    "Olive and Mateo both bake. I refuse to choose a favourite.",
    "Priya and I are the town's two official tasters. We just never told anyone.",
    "Hot bread beats everything. I will not be argued with.",
    "I can tell a good crust by the sound it makes.",
  ],
  needs: [
    { say: "Is that flour? The bakery will cry with joy.", when: has("flour", "eggs", "milk") },
    { say: "Cake? Cake! Do you want to see me forget my manners?", when: has("cake", "biscuits", "bread") },
    "Flour, eggs and milk keep the bakery running. Anything you bring helps me, indirectly.",
    "If the Market gets fixed up, there'll be even more bread. I'm rooting for it.",
  ],
  story: [
    "I came here for work and stayed for the bread. That's the whole story.",
    "I can't bake at all. I just know a lot about eating.",
    { say: "I'm learning though. Elsie is teaching me to fold dough. Slowly.", minTalks: 3 },
    { say: "You're easy to be around. Like a warm loaf.", minTalks: 6 },
  ],
  gatherings: {
    planting: "There's herb bread. HERB bread. Spring is my favourite now.",
    river: "Fried fish in a bread roll. Whoever thought of it should be mayor.",
    harvest: "I've had the bread. And the other bread. I'm pacing myself. I'm not.",
    longnight: "Hot bread in cold hands. I may never go indoors again.",
  },
  bye: ["Bye! I'm off to the bakery. Again.", "See you! Save me a crust.", "Gotta run. Bread waits for no one.", "Later! Come by when it's fresh."],
};
