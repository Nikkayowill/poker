import { below, delivered, has, stage, type Persona } from "../types";

/** Quinn: grocery manager. Brisk, organized, talks in inventory lists and fair prices. */
export const QUINN: Persona = {
  asks: { general: "How's the store?", needs: "What's low?" },
  hello: {
    first: ["You're the farmer. Quinn. I run the grocery. Got two minutes? I've got one.", "Good, a new supplier. Walk with me, I'm counting."],
    regular: ["Farmer. Got two minutes? I've got one.", "Hey. Walk with me, I'm counting.", "Good, it's you. Saves me a trip.", "Clipboard says it's you. Hello."],
    again: ["Back? Good. Shelves just emptied again.", "Twice in a day. Is something wrong with the order?"],
    away: ["Haven't seen you in days. Shelves have. Greens are gone.", "There you are. I've been checking the board for you."],
  },
  general: [
    "Every shopper gets the same smile. Coins or vouchers.",
    "Nothing rots in my store. Nothing.",
    "I'll hire anyone who shows up on time.",
    "Cheese. Never enough cheese.",
    "The Supply Board is the town's grocery list.",
    "Thin margins, full shelves. That's the job.",
  ],
  needs: [
    { say: "Peppers, tomatoes, broccoli? Those go first. Hand them over.", when: has("tomato", "bell_pepper", "broccoli", "pepper", "green_bean", "celery", "eggplant") },
    { say: "Eggs? Good. Eggs move fast.", when: has("eggs", "milk", "flour") },
    { say: "Twenty deliveries is where I can start repairs. We're not there yet. Keep going.", when: below("grocery", 1) },
    { say: "You hit twenty deliveries. Repairs are open. Gold, wood and stone, and the store gets its first fix.", when: delivered("grocery", 20) },
    { say: "Shelves look great since the repair. Busier now, too. Good.", when: stage("grocery", 1) },
    "Eggs, milk, flour, greens. In that order. The board has what's low.",
    "When the truck comes up short, we feel it two days later.",
  ],
  story: [
    "Big stores threw out good food every night. I quit over it.",
    "Fair price for every shopper. That's the rule.",
    { say: "Used to manage a supermarket. Never felt useful. Now I do.", minTalks: 3 },
    { say: "You're the reason I've got stock. I don't say it often. Thanks.", minTalks: 6 },
  ],
  gift: ["For me? Is it fresh? Okay, let me see.", "A gift. That's unnecessary. Show me anyway."],
  bye: ["Right. Deliveries.", "Back to the counter.", "Bring me tomatoes. Bye.", "Shelves won't stock themselves."],
};
