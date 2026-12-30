import { all, below, fitness, has, heard, news, not, practised, stage, type Persona } from "../types";

/** Kito (stored as `kiko`): trainer. */
export const KIKO: Persona = {
  asks: { general: "How's training?", needs: "Can I help?" },
  hello: {
    first: ["Welcome, my friend. I am Kito. I train people. You look strong already.", "Ah, hello! Breathe first, then we talk."],
    regular: ["My friend! How is the body today?", "Ah, good to see you. Stand tall.", "Welcome, welcome. You look strong today.", "Hello, farmer. Shoulders back."],
    again: ["You are back! Good. Consistency is everything.", "Twice today! You are training already."],
    away: ["A few days away! The body forgets. Let us start easy.", "My friend! Where have you been? Come, stretch."],
  },
  general: [
    { say: "Felix led me all the way to the bridge. Don't tell him how hard I had to run.", when: news("felix", 4, 0) },
    { say: "Felix nearly had me at the finish. I asked him for another race. I need it more than he does.", when: news("felix", 5, 1) },
    { say: "In the afternoon I teach the small ones. They do not listen. They are magnificent.", when: heard("kiko", 4) },
    { say: "You hunt now, I hear. It is patience training. The hardest kind.", when: practised("hunting", 3) },
    { say: "Ada is very good with the small ones. She says nothing and they follow her. This is a gift.", when: heard("ada", 4) },
    "Small steps every day. That is how a mountain moves.",
    "Bruno did ten push-ups today. Ten! I am proud.",
    "Rest is part of training. Sleep well tonight.",
    "Do not compare. Only be better than yesterday.",
    "Venison stew after a long run. Ah. Perfect.",
    "Carrying water is training. You are already an athlete.",
    { say: "The bag is ready inside. Hit it, rest, hit it again. Each round costs a little energy and gives you strength.", when: all(stage("gym", 1), not(fitness(3))) },
    { say: "The bag cannot teach you more. The treadmill can, once the gym has its next repair. Wood and stone, my friend.", when: all(below("gym", 2), fitness(3)) },
    { say: "The treadmill is running! Legs and lungs. Go there now, the bag is behind you.", when: all(stage("gym", 2), fitness(3), not(fitness(6))) },
    { say: "You have outgrown the treadmill. Fix the gym once more and we get the weights.", when: all(below("gym", 3), fitness(6)) },
    { say: "Weights now. The bench in the corner. Slow and steady, no rush.", when: all(stage("gym", 3), fitness(6), not(fitness(10))) },
    { say: "Have you noticed? Casting a line does not wear you like before. Training pays you back.", when: all(fitness(3), not(fitness(6))) },
    { say: "Have you noticed? The axe does not tire you like before. Training pays you back every day.", when: fitness(6) },
    { say: "I have nothing left to teach you. You are as strong as a person can be. Now go and show the farm.", when: fitness(10) },
  ],
  needs: [
    { say: "Spinach! Broccoli! Bell pepper! Now we are talking, those make a strong body.", when: has("spinach", "broccoli", "bell_pepper") },
    { say: "Is that trout? High-protein. Beautiful.", when: has("trout", "prime_venison", "venison_stew") },
    { say: "The gym is waiting on the shelter. Once people are warm and fed, we rebuild it together.", when: below("shelter", 1) },
    { say: "The gym is open! Bring wood and stone for the next stage, and we will grow it.", when: all(stage("gym", 1), below("gym", 3)) },
    { say: "A strong town starts at the shelter. Then the gym. Then everything.", when: below("shelter", 2) },
    "Eat your greens. Spinach, broccoli. Your legs will thank you.",
  ],
  story: [
    "I ran a gym once, back home. Good people. Hard work.",
    "I have five nieces and nephews. They would beat you in a race. All five.",
    { say: "Here, I have a new start. I do not take it for granted.", minTalks: 3 },
    { say: "I came with very little. But I learned this: the body can rebuild, and so can a life.", minTalks: 6 },
    { say: "You have made this town my home. Thank you, my friend.", minTalks: 9 },
  ],
  gift: ["For me? You are too kind. Let me see.", "A gift! My friend. Thank you. Show me."],
  friend: {
    hello: ["Ah, my good friend. My day is already better.", "There is my friend! Stand tall, let me see you."],
    close: ["You are family here. Family does not need to knock."],
    home: ["You are home! Good. Rest today. Tomorrow we begin again."],
    story: ["I tell my nieces and nephews about you. The youngest thinks you are very tall.", "Back home, my face was on the posters for my gym. Here I am only Kito. I find I prefer it.", "I arrived with five hundred dollars and good posture. One of these I still have."],
  },
  thanks: {
    loved: ["This is what strong people eat. You know me well!", "Beautiful. My body thanks you. So do I."],
    liked: ["Very good. Simple, honest fuel. Thank you."],
    neutral: ["Thank you, my friend. A kind heart is also strong. So is spinach."],
    already: "One gift is enough for one day. Even kindness needs a rest day.",
  },
  recalls: {
    loved: "My friend, I still speak of {gift}. With respect.",
    first: "You first came to me with {gift}. A strong beginning.",
  },
  repairs: {
    gym: "You paid for {round} at the gym, my friend. A strong town needs a strong room. I will make it worth it.",
  },
  visit: {
    call: "My friend! It is Kito, at your gate. I walked out. The road is good training.",
    hello: ["This is where your strength comes from. Earth, water, lifting. It is the oldest gym there is.", { say: "Spinach? From this ground? Now I understand everything about you.", when: has("spinach") }],
  },
  gatherings: {
    planting: "A new season, my friend. The ground begins again, and so may we.",
    river: "My friend! We swam at dawn. The river is the best coach. It never flatters.",
    harvest: "My friend! At the harvest supper we rest and we eat. This also is training. Sit, sit.",
    longnight: "Even the longest winter ends, my friend. I have learned this more than once.",
  },
  bye: ["Go well. Drink water.", "One rep, one day. See you, my friend.", "Shoulders back as you walk away. Good.", "Come train with us soon."],
};
