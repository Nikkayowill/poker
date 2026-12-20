import { has, morning, type Persona } from "../types";

/** Lena: can never walk past the bakery. Warm, greedy for bread, taste-tests everything. */
export const LENA: Persona = {
  asks: { general: "Been to the bakery?", needs: "Need anything?" },
  hello: {
    first: ["Hi! I'm Lena. I can never walk past the bakery. It's a problem.", "Oh, a new face! Do you like bread? Say yes."],
    regular: ["Hi! Smell that? Bakery. I can't resist.", "Hello! Have you eaten? I have, twice.", "Oh, hi! I was just going to the bakery. Come?", { say: "Morning! First loaf's out. I may have had some.", when: morning }],
    again: ["Hi again! I went back to the bakery. Don't tell anyone.", "Oh. You again. I mean that happily."],
    away: ["There you are! I've been surviving on bread.", "You've been gone ages! Mateo made something new. Come on."],
  },
  general: [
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
    "If the grocery gets fixed up, there'll be even more bread. I'm rooting for it.",
  ],
  story: [
    "I came here for work and stayed for the bread. That's the whole story.",
    "I can't bake at all. I just know a lot about eating.",
    { say: "I'm learning though. Elsie is teaching me to fold dough. Slowly.", minTalks: 3 },
    { say: "You're easy to be around. Like a warm loaf.", minTalks: 6 },
  ],
  gift: ["For me? Is it edible? Okay, show me.", "A gift! Don't tease. What is it?"],
  bye: ["Bye! I'm off to the bakery. Again.", "See you! Save me a crust.", "Gotta run. Bread waits for no one.", "Later! Come by when it's fresh."],
};
