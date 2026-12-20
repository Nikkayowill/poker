import { has, morning, type Persona } from "../types";

/** Olive: up before the birds, bakes loaves. Warm, early-rising, loves the craft of flour and yeast. */
export const OLIVE: Persona = {
  asks: { general: "Been up long?", needs: "How's the baking?" },
  hello: {
    first: ["Oh, hello! I'm Olive. Up before the birds, and glad of it.", "Welcome! You smell the bread? That's me."],
    regular: ["Hello, love. Loaf's just out.", "Oh, hello! Come in, it's warm.", { say: "Morning! You're up early. I like that.", when: morning }, "Hello, farmer. How's the soil?"],
    again: ["Back again! Another loaf?", "Twice in a day. You're a regular."],
    away: ["Oh, you've been away! The oven missed you.", "There you are, love. I was beginning to worry."],
  },
  general: [
    "Loaf came out better than yesterday's. I'll take it.",
    "Flour's the whole game.",
    "Mateo does cakes, I do loaves. We never fight. Much.",
    "Up before the birds, and glad of it.",
    "A cold morning and a warm oven. Best arrangement there is.",
    "Lena eats half my samples. I let her.",
  ],
  needs: [
    { say: "Flour! Eggs! Milk! Bring them in, bring them in.", when: has("flour", "eggs", "milk") },
    { say: "Wheat? That's next year's bread. Thank you.", when: has("wheat") },
    "Wheat makes flour makes bread. The whole town runs on it.",
    "Bread for the shelter. I make extra every day. More wheat means more loaves.",
  ],
  story: [
    "I learned to bake from my mother. She had a wood oven that smoked.",
    "I like the hour before dawn. It's the only quiet I get.",
    { say: "I've baked for every wedding in this town. And a few funerals.", minTalks: 4 },
    { say: "You grow what I bake. Between us, we feed this place.", minTalks: 7 },
  ],
  gift: ["For me, love? Oh, how kind.", "A gift. Let me see."],
  bye: ["Off you go, love. Mind the heat.", "Come by early. The first loaf is the best.", "Bye now. Eat something warm.", "Take a roll for the road."],
};
