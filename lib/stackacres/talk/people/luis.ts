import { has, heard, news, practised, stage, type Persona } from "../types";

export const LUIS: Persona = {
  asks: { general: "How's the garden?", needs: "What should I grow?" },
  hello: {
    first: ["Ah, hello. I'm Luis. Come, see the beds. Dirt on your boots? Good sign.", "Hola. New farmer? Welcome. Slow down a minute."],
    regular: ["Ah, hello. Come, see the beds.", "Hey, farmer. Dirt under your nails too?", "Good to see you. The beans say hi.", "Hola. Slow down a minute."],
    again: ["Back again? The tomatoes are glad.", "Twice today! They'll start expecting you."],
    away: ["There you are. The beds here missed you. So did I, a little.", "A few days! Tell me everything. How are your plants?"],
  },
  general: [
    { say: "Cora's seed came up. I look in on it every morning. A plant like that should have company.", when: news("cora", 4, 0) },
    { say: "Cora still has her mother's seed. She's right to wait. It isn't the seed that has to be ready.", when: news("cora", 5, 1) },
    { say: "I sit on the bench before supper now. I do nothing. I am learning it slowly, like English.", when: heard("luis", 4) },
    { say: "People ask me about growing things. Lately I tell them, go and ask the farmer.", when: practised("farming", 8) },
    { say: "Quinn has a column called 'spare' now. She showed it to me like a picture of a grandchild.", when: heard("quinn", 4) },
    { say: "Dev talks, I write. Forty pages of everything he knows. My hand hurts. I would not stop for anything.", when: heard("dev", 3) },
    { say: "Beara's channel kept my low beds dry in the hard rain. I owe that girl a great many tomatoes.", when: heard("ivy", 3) },
    { say: "The Market takes every box the garden sends now. Nothing wilts in the back any more.", when: stage("grocery", 3) },
    "Tomatoes like to be talked to. I'm serious.",
    "Umar and I trade seeds. His beans, my peppers.",
    "Dev says I plant too close. He might be right.",
    "Eggplant is shy at first. Then it shows off.",
    "A salad from your own garden tastes different. Better.",
    "Straw keeps the soil warm. A free blanket for the beds.",
    { say: "The Market has a whole row for local vegetables. I walked past it four times.", when: stage("grocery", 1) },
  ],
  needs: [
    { say: "Tomatoes! Bring those to the Supply Board. Families need them.", when: has("tomato", "broccoli", "celery", "green_bean", "eggplant") },
    "Fresh vegetables on the Supply Board go straight to the Market.",
    "Every order you fill brings the Market closer to a fix-up.",
    "Grow a little of everything. The board always wants something.",
    "Celery is fussy. Water it like you mean it.",
    "Ten minutes is all it takes to teach someone to grow. Want me to show you?",
  ],
  story: [
    "I followed the harvests for years. Never one place to call home.",
    "A family with a garden box eats better all month.",
    { say: "Here, I finally put down roots. Like my tomatoes.", minTalks: 3 },
    { say: "I carry seeds in my pocket. Always. You never know who needs a start.", minTalks: 5 },
    { say: "Ray and Dev and you. This is the best garden crew I've had.", minTalks: 8 },
  ],
  gift: ["For me? Gracias. Let me see.", "A gift! You're kind. Let me look."],
  friend: {
    hello: ["Ah, my friend. Come, I want to show you something growing.", "There you are. I was just telling the beans about you."],
    close: ["Mi amigo. Sit in the dirt with me a minute."],
    home: ["You're home. Everything grows better with you around. I'm serious."],
    story: ["In all those years on the road I never kept a friend past one season. Look at us.", "Ten minutes. That's all it takes to teach someone to plant. I've timed it."],
  },
  thanks: {
    loved: ["Look at the colour on that. Somebody was patient with it. Gracias.", "Ah, this is beautiful. You can taste good soil. Gracias."],
    liked: ["Useful and kind. Gracias. You think of everything."],
    neutral: ["Gracias. That's good of you. You know I'm a tomato man, though."],
    already: "You already gave me something today. Let it settle, like seed. Tomorrow.",
  },
  recalls: {
    loved: "I was thinking of {gift} while I watered. A good thought to water with.",
    first: "The first time, you brought me {gift}. Small seed. Look at it now.",
  },
  repairs: {
    grocery: "You paid for {round} on the Market. More shelf for the garden boxes. The beans send their regards.",
  },
  visit: {
    call: "Hola! Luis, at your gate. I came to see how your ground is doing.",
    hello: ["Ah. Good soil. Dark. You've been feeding it. You can't hide that from me.", { say: "Those tomatoes are yours? Look at the colour. Somebody out here has patience.", when: has("tomato") }, "You keep animals as well. {animal}, is it? Good. Their muck is half of why your soil is dark."],
  },
  gatherings: {
    planting: "My favourite supper. Everything is still possible. Nothing has bolted yet.",
    river: "The beds can spare me one afternoon. I told them. They sulked a little.",
    harvest: "Everything on this table came out of the ground near here. That is a good feeling. Eat.",
    longnight: "Under all this cold the seeds are already thinking. I can feel it.",
  },
  bye: ["Go on. Your crops miss you.", "Back to the weeding.", "Grow something good today.", "Hasta luego, farmer."],
};
