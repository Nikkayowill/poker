import { has, type Persona } from "../types";

/** Pierre: old-school Italian chef, proud of his craft, guarded but warming. Dry, self-deprecating, passionate at a stove. */
export const PIERRE: Persona = {
  asks: { general: "How's the kitchen?", needs: "What do you need?" },
  hello: {
    first: ["Ah. You. The farmer. Pierre. I cook. Or I used to cook. Or I do. Let us see.", "Hm. A new face. Do you taste your food, or only eat it?"],
    regular: ["Ah, you. Bring me something good?", "Taste first, talk later.", "My kitchen is open. Mostly.", "Hello. Don't touch the knives."],
    again: ["Ah, again. Something wrong with the food?", "Twice today. You like trouble, or you like my cooking."],
    away: ["Ah, you're alive. I was starting to wonder about the tomatoes.", "A few days gone. The kitchen noticed."],
  },
  general: [
    "A kitchen needs people to feed.",
    "Real tomatoes. Finally.",
    "Yusuf and I argue about spice. He is wrong, and very loud.",
    "Bruno says a long walk clears the mind. I say a good soup does the same.",
    "Gemma got me a clean jacket. I felt like a chef again. Don't tell her I said so.",
    "Salt, fat, acid, heat. The rest is conversation.",
  ],
  needs: [
    { say: "Tomatoes. Bell peppers. Cheese. Trout. These I will cook. Bring them.", when: has("tomato", "bell_pepper", "cheese", "trout", "prime_venison") },
    { say: "Flour? Good. A little flour and patience, you can build a dinner.", when: has("flour", "bread", "stew") },
    "Fresh ingredients. That is all I ask. Everything else I can do.",
    "Bring me tomato, pepper, trout. I will tell you what a real dinner is.",
    "A stew from your farm, made right. That would feed half the shelter.",
  ],
  story: [
    "I was a head chef once. Good job, good pay. I wanted my own place.",
    "Cooking is respect. For the ingredient, for the person who eats.",
    { say: "I opened my own place. It did not work. I forgot that a kitchen needs people, not only a chef.", minTalks: 3 },
    { say: "Here, I cook for people who actually need a good meal. That is better than the old job.", minTalks: 5 },
    { say: "You believe in me a little. Maybe more than I do. Thank you.", minTalks: 8 },
  ],
  gift: ["For me? Hm. Let us see if it is worthy.", "Ah. A gift. Show me. Slowly."],
  bye: ["Go. The stove is calling.", "A bientot. Or whatever. Bye.", "Come hungry next time.", "Eat something real today."],
};
