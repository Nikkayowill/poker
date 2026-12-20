import { has, morning, type Persona } from "../types";

/** Mateo (stored as `maya`): town baker. Warm, theatrical, bread metaphors, running on coffee. */
export const MAYA: Persona = {
  asks: { general: "How's the bakery?", needs: "What does the bakery need?" },
  hello: {
    first: ["Ah! A new face! I'm Mateo. Smell that? That's my whole personality.", "Welcome! Sit, sit! You look like someone who needs bread."],
    regular: ["Ah! There they are!", "My friend! You smell that? That's victory.", "Farmer! Sit, sit. I've been up since four.", { say: "Morning! Ovens are on, my friend!", when: morning }],
    again: ["Again! You can't stay away from the bread!", "Twice in a day. I'm flattered."],
    away: ["Where have you been?! The bread has been waiting!", "A few days! I almost burnt a tray with worry. Almost."],
  },
  general: [
    "You knead it, you rest it, you trust it. Like people.",
    "Elsie's scones? Perfect. I told her. She went red.",
    "Coffee number four. Don't count.",
    "Burnt one tray today. We don't talk about it.",
    "Life is like sourdough. Feed it every day.",
    "You rush the dough, you get a brick. Give people time to rise.",
  ],
  needs: [
    { say: "Eggs! Beautiful. Fresh eggs make a crust sing.", when: has("eggs") },
    { say: "Is that flour? Bring it, bring it!", when: has("flour") },
    { say: "Milk! The shelter breakfast is saved.", when: has("milk") },
    "The ovens run on flour, eggs and milk. Bring me any of them!",
    "Wheat for flour, hens for eggs, cows for milk. That's a bakery, my friend.",
    "The shelter gets the first loaves. Always. Keep the board orders coming.",
  ],
  story: [
    "My grandmother baked for half her building. I bake for the whole town.",
    "I bought this bakery with pocket change and stubbornness.",
    { say: "She taught me: bread is how you say you care.", minTalks: 3 },
    { say: "Elsie has real talent. One day the bakery's hers too. I'll make sure.", minTalks: 5 },
    { say: "You keep this town fed, my friend. That is the best thing a person can do.", minTalks: 8 },
  ],
  gift: ["For me?! You spoil me! Let me see!", "A gift! My heart! Show me, show me!"],
  bye: ["The ovens are calling! Go, go!", "Back to the dough!", "I need a nap. Bye!", "Come by early. The first loaf is the best one."],
};
