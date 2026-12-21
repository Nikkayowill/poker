import { has, type Persona } from "../types";

/** Luis: garden coordinator. Patient, warm, unhurried, talks about plants like old friends. */
export const LUIS: Persona = {
  asks: { general: "How's the garden?", needs: "What should I grow?" },
  hello: {
    first: ["Ah, hello. I'm Luis. Come, see the beds. Dirt on your boots? Good sign.", "Hola. New farmer? Welcome. Slow down a minute."],
    regular: ["Ah, hello. Come, see the beds.", "Hey, farmer. Dirt under your nails too?", "Good to see you. The beans say hi.", "Hola. Slow down a minute."],
    again: ["Back again? The tomatoes are glad.", "Twice today! They'll start expecting you."],
    away: ["There you are. The beds missed you. I watered yours a little. Hope that's okay.", "A few days! Tell me everything. How are your plants?"],
  },
  general: [
    "Tomatoes like to be talked to. I'm serious.",
    "Umar and I trade seeds. His beans, my peppers.",
    "Dev says I plant too close. He might be right.",
    "Eggplant is shy at first. Then it shows off.",
    "A salad from your own garden tastes different. Better.",
    "Straw keeps the soil warm. A free blanket for the beds.",
  ],
  needs: [
    { say: "Tomatoes! Bring those to the Supply Board. Families need them.", when: has("tomato", "broccoli", "celery", "green_bean", "eggplant") },
    "Fresh vegetables on the Supply Board go straight to the grocery.",
    "Every order you fill brings the grocery closer to a fix-up.",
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
  bye: ["Go on. Your crops miss you.", "Back to the weeding.", "Grow something good today.", "Hasta luego, farmer."],
};
