import { sold } from "../sold";
import { delivered, evening, has, heard, keeps, late, morning, news, not, owns, rainy, stage, type Persona } from "../types";

/** Mateo (stored as `maya`): town baker. */
export const MAYA: Persona = {
  asks: { general: "How's the bakery?", needs: "What does the bakery need?" },
  hello: {
    first: ["Ah! A new face! I'm Mateo. Smell that? That's my whole personality.", "Welcome! Sit, sit! You look like someone who needs bread."],
    regular: [
      "Ah! There they are!", "My friend! You smell that? That's victory.", "Farmer! Sit, sit. I've been up since four.", { say: "Morning! Ovens are on, my friend!", when: morning },
      { say: "Oh! Was I shouting? Sorry. I forget how quiet it gets this late.", when: late },
    ],
    again: [
      "Again! You can't stay away from the bread!", "Twice in a day. I'm flattered.",
      { say: "Back again! Shh. I'm trying to remember if I covered the dough.", when: late },
    ],
    away: ["Where have you been?! The bread has been waiting!", "A few days! I almost burnt a tray with worry. Almost."],
  },
  general: [
    { say: "I make a thumbprint in my own roll so I can find it later.", when: (c) => c.talks >= 20 },
    { say: "Olive can tell when the oven's hot by how the flour smells. I'm still using the dial.", when: (c) => c.talks >= 40 },
    { say: "There's a lad who comes in just to watch me braid dough. He does it with his shoelaces.", when: (c) => c.talks >= 60 },
    { say: "Lena's loaf SOLD! I clapped! The customer was frightened!", when: news("lena", 5, 0) },
    { say: "Olive has a secret recipe! She says I must wait until she's gone! I said take your time!", when: news("olive", 5, 1) },
    { say: "There is {sold} of yours at the elevator! I am going to run there! I am running!", when: sold("grain") },
    { say: "{hens} on your farm! Do you know what that is? That is eggs! That is BRIOCHE!", when: keeps("hen", 3) },
    { say: "Pierre used my bread for his shelter supper! He called it 'acceptable'. From Pierre, that's a medal!", when: heard("pierre", 4) },
    "You knead it, you rest it, you trust it. Like people.",
    "Elsie's scones? Perfect. I told her. She went red.",
    "Coffee number four. Don't count.",
    { say: "Elsie has a key now! She's in before me. Before ME!", when: heard("elsie", 3) },
    { say: "Have you seen Elsie, out front, with her own card? Go and look! I can't, I'll cry again!", when: heard("elsie", 4) },
    "Burnt one tray today. We don't talk about it.",
    "Life is like sourdough. Feed it every day.",
    "You rush the dough, you get a brick. Give people time to rise.",
    { say: "The shelter gets warm rolls and has a warm room to eat them in. That's you, my friend.", when: stage("shelter", 1) },
    { say: "The ovens are yours now. Treat them like family. Feed them, and don't slam the door.", when: owns("bakery") },
    { say: "The first tray sold while I was getting the second one out! Who told everybody?", when: morning },
    { say: "The windows are all steamed up. Elsie drew me in the steam. She got my nose just right!", when: rainy },
    { say: "I just swept under the counter. Found my good spoon! I've been looking for weeks.", when: evening },
    { say: "I woke up at four and heard Olive working. Rolled right over! Slept another hour!", when: heard("maya", 4) },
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
    { say: "I bought this bakery with pocket change and stubbornness.", when: not(owns("bakery")) },
    { say: "She taught me: bread is how you say you care.", minTalks: 3 },
    { say: "Elsie has real talent. One day the bakery's hers too. I'll make sure.", minTalks: 5 },
    { say: "You keep this town fed, my friend. That is the best thing a person can do.", when: delivered(10), minTalks: 8 },
  ],
  gift: ["For me?! You spoil me! Let me see!", "A gift! My heart! Show me, show me!"],
  friend: {
    hello: ["My favourite farmer! The kettle's on, sit!", "There they are! I put a loaf aside for you!"],
    close: ["You! In! Sit! You're family, you don't wait at the counter!"],
    home: ["You're home! Stop everything! Somebody cut the bread!"],
    story: ["My grandmother would have fed you until you couldn't stand. I try to do her proud.", { say: "Elsie told you about her diploma? Good. I saw it the first day. I don't push. Good dough, you leave alone.", when: heard("elsie", 1) }],
  },
  thanks: {
    loved: ["This is going straight in the morning dough! You're an angel!", "Look at this! Perfect! The ovens are going to sing!"],
    liked: ["Somebody baked for the baker! Do you know how rare that is?"],
    neutral: ["Ha! For me? Wonderful! Not eggs, but wonderful!"],
    already: "Enough! You've been too good to me today already! Tomorrow, my friend!",
  },
  recalls: {
    loved: "I dreamed about {gift}! I woke up smiling! At four, but smiling!",
    first: "Do you remember {gift}? The first thing you ever brought me! I tell everybody!",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter! More tables, more breakfasts! I'm doubling the dough!",
  },
  visit: {
    call: "HELLO! It's Mateo! At your gate! I closed the bakery for an hour! Don't tell anyone!",
    hello: [
      "So THIS is where my flour is born! Look at it! I'm going to cry in your field!", { say: "Wheat! Yours! Do you know what this becomes? Everything! It becomes everything!", when: has("wheat") }, { say: "{hens}! The source of all eggs! I want to thank each one personally!", when: keeps("hen") },
      { say: "It's lunchtime! Can we sit a minute? I usually eat standing up.", when: (c) => c.hour >= 12 },
    ],
  },
  gatherings: {
    planting: "The first loaf of spring! Smell it! It smells like starting over!",
    river: "Too hot to bake! So I baked at midnight! There are rolls! Take two!",
    harvest: "BREAD FOR EVERYONE! I baked since three! I regret nothing! Sit, eat!",
    longnight: "HOT ROLLS! Straight from the oven! One in each hand, that's what they're for!",
  },
  bye: ["The ovens are calling! Go, go!", "Back to the dough!", "I need a nap. Bye!", "Come by early. The first loaf is the best one."],
};
