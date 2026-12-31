import { sold } from "../sold";
import { evening, has, heard, late, morning, owns, rainy, stage, type Persona } from "../types";

export const PIERRE: Persona = {
  asks: { general: "How's the kitchen?", needs: "What do you need?" },
  hello: {
    first: ["Ah. You. The farmer. Pierre. I cook. Or I used to cook. Or I do. Let us see.", "Hm. A new face. Do you taste your food, or only eat it?"],
    regular: [
      "Ah, you. Bring me something good?", "Taste first, talk later.", "My kitchen is open. Mostly.", "Hello. Don't touch the knives.",
      { say: "You are up late. Have you eaten?", when: late },
    ],
    again: [
      "Ah, again. Something wrong with the food?", "Twice today. You like trouble, or you like my cooking.",
      { say: "Ah, you again. I was about to put the kettle on. Tea?", when: late },
    ],
    away: ["Ah, you're alive. I was starting to wonder about the tomatoes.", "A few days gone. The kitchen noticed."],
  },
  general: [
    { say: "I keep a little dish of salt by the stove. I want to feel how much goes in.", when: (c) => c.talks >= 20 },
    { say: "Yusuf brought fish round. We spent half an hour arguing over a lemon.", when: (c) => c.talks >= 40 },
    { say: "The first time I cooked for Ray he asked for ketchup. I keep a bottle for him now.", when: (c) => c.talks >= 60 },
    { say: "I cook at the hall at noon now. Twelve plates, sometimes more. Nobody sends one back. I check.", when: heard("pierre", 4) },
    { say: "I saw your {sold} at the general store. Good colour. I looked twice. You may be proud.", when: sold("garden") },
    { say: "Yusuf puts lemon in everything when I am not looking. I am always looking. I let him.", when: heard("yusuf", 3) },
    { say: "I keep the menu in my pocket. Five dishes. I take it out and look at it. Do not tell anyone.", when: heard("pierre", 4) },
    "A kitchen needs people to feed.",
    "Real tomatoes. Finally.",
    "Yusuf and I argue about spice. He is wrong, and very loud.",
    "Bruno says a long walk clears the mind. I say a good soup does the same.",
    "Gemma got me a clean jacket. I felt like a chef again. Don't tell her I said so.",
    "Salt, fat, acid, heat. The rest is conversation.",
    { say: "The shelter has a proper kitchen now. I have opinions about the spoons.", when: stage("shelter", 2) },
    { say: "You have a restaurant now. People to feed. Do not waste it on bad soup.", when: owns("restaurant") },
    { say: "I broke a yolk turning the eggs. That one was mine.", when: morning },
    { say: "I want onion soup when it rains. With the bread almost burnt.", when: rainy },
    { say: "I can still smell garlic on my fingers. I peeled a whole head for supper.", when: evening },
    { say: "Ray likes the edges of his eggs crisp. He finally told me.", when: heard("pierre", 3) },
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
  friend: {
    hello: ["Ah, my friend. Come, taste this. Be honest.", "You. Good. I was about to salt something and I need a witness."],
    close: ["For you, the kitchen is always open. Even when it is closed.", "Siediti. Sit. For a friend I cook without being asked."],
    home: ["You are back. Sit. You will eat first, then you will explain."],
    story: ["When you put something good in my hands, I remember why I started.", "After my restaurant closed I gambled, I smoked, I hid. Now I count tomatoes, not cards. It is better arithmetic.", "My nonna said never trust a thin sauce or a quiet kitchen. I was both, for a while."],
  },
  thanks: {
    loved: ["Look at this. Look at it! Tonight I cook properly.", "Ah. You chose well. This I will not hide under a sauce."],
    liked: ["Good. Honest food. I can work with this."],
    neutral: ["Hm. Thank you. It is not a tomato, but thank you."],
    already: "One gift a day. More, and I get sentimental. Tomorrow.",
  },
  recalls: {
    loved: "I have thought about {gift}. I found nothing to complain about. I looked.",
    first: "You came with {gift}, the first time. I thought, this one can be taught.",
  },
  gatherings: {
    planting: "Spring greens, barely cooked. For once the town has done it correctly.",
    river: "They fry the fish in the open air. It is chaos. It is also delicious.",
    harvest: "I did not cook this. I have opinions. I am keeping them, because it is a party.",
    longnight: "Hot soup, outdoors, in the cold. It tastes better. I do not know why. It annoys me.",
  },
  bye: ["Go. The stove is calling.", "Until next time. Or whatever. Bye.", "Come hungry next time.", "Eat something real today."],
};
