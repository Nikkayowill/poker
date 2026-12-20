import { delivered, has, rainy, type Persona } from "../types";

/** Pablo: smooth, witty, quick with numbers. Reads the Supply Board like an odds sheet. */
export const PABLO: Persona = {
  asks: { general: "What's the word?", needs: "Any odds for me?" },
  hello: {
    first: ["Well, well. New farmer. Pablo. I know every rumor in this town. Sit, I'll tell you three.", "Pull up a stool. Figure of speech. Welcome."],
    regular: ["Farmer. What's the word?", "Hey, look who showed up.", "There's my favourite face on this road.", { say: "Rain. Told you. Seventy percent.", when: rainy }],
    again: ["Twice in a day. Odds on a third?", "Back so soon. I'll take that as a compliment."],
    away: ["Haven't seen you in days. I put money on you being busy. I won.", "There you are. Missed you. Statistically."],
  },
  general: [
    "You hear things at the inn. Most of them true.",
    "Jonah tells a fish story like a pro.",
    "Beat Bruno at cards again. He takes it well.",
    "Know when to walk away. Best rule there is.",
    "Numbers don't lie. People do, a little.",
    "Meat pie and a good story. That's my evening.",
  ],
  needs: [
    { say: "Is that cloth? Gemma would trade a coat for that. Just saying.", when: has("cloth") },
    { say: "The board's wide open. Fill a few orders, the grocery fixes up, the Station gets its turn.", when: delivered("grocery", 20) },
    "Supply Board's the surest thing in town. Fill an order, get paid.",
    "Check the board often. Fill what you can, skip what you can't.",
    "Gemma needs hands for heavy supply runs. If you're short, I can haul.",
  ],
  story: [
    "Used to dispatch freight. Now I dispatch myself to the inn.",
    "Hauled cloth for Gemma all morning. Nobody tells you how heavy a bolt of wool is.",
    { say: "Lost the job when the company folded. Funny how fast things go.", minTalks: 3 },
    { say: "I'm saving up. Slowly. Smartly. Don't tell the others.", minTalks: 5 },
    { say: "You're good people. I can read people. You're good people.", minTalks: 8 },
  ],
  gift: ["For me? Now we're talking. Lemme see.", "A gift. I accept. Show me."],
  bye: ["Alright, the lounge awaits.", "Gemma's waving. Gotta haul.", "Catch you later. Odds are good.", "Stay sharp, farmer."],
};
