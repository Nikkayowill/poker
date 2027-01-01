import { collecting, evening, has, heard, late, morning, news, owns, rainy, stage, type Persona } from "../types";

export const PABLO: Persona = {
  asks: { general: "What's the word?", needs: "Any odds for me?" },
  hello: {
    first: ["Well, well. New farmer. Pablo. I know every rumor in this town. Sit, I'll tell you three.", "Pull up a stool. Figure of speech. Welcome."],
    regular: [
      "Farmer. What's the word?", "Hey, look who showed up.", "There's my favourite face on this road.", { say: "Rain. Told you. Seventy percent.", when: rainy },
      { say: "Hey. Couldn't sleep. Used to work the night shift on dispatch.", when: late },
    ],
    again: [
      "Twice in a day. Odds on a third?", "Back so soon. I'll take that as a compliment.",
      { say: "Back for a chat? Good. Gets quiet after the last hand.", when: late },
    ],
    away: ["Haven't seen you in days. I put money on you being busy. I won.", "There you are. Missed you. Statistically."],
  },
  general: [
    { say: "Sam's got a guest with two suitcases full of sheet music. That's all I've got so far.", when: (c) => c.talks >= 20 },
    { say: "That musician at the inn? Piano tuner. I owe Sam a dollar.", when: (c) => c.talks >= 40 },
    { say: "I used to phone my sister for news. These days she rings me halfway through supper.", when: (c) => c.talks >= 60 },
    { say: "Sam's father left his ladle behind. Forgot it, Sam says. Long odds on that.", when: news("sam", 5, 0) },
    { say: "Sam's framed a letter that says 'Not bad.' Even money it's the best review in town.", when: news("sam", 5, 1) },
    { say: "Gemma's lad got the job. That's eight, she says. I've stopped giving odds against her.", when: heard("gemma", 4) },
    { say: "Bruno plays to a number and stops. I respect it. It's terrible for my income.", when: heard("bruno", 3) },
    "You hear things at the inn. Most of them true.",
    "Jonah tells a fish story like a pro.",
    "Beat Bruno at cards again. He takes it well.",
    "Know when to walk away. Best rule there is.",
    "Numbers don't lie. People do, a little.",
    "Meat pie and a good story. That's my evening.",
    { say: "Had good odds the station would never open. Happiest bet I ever lost.", when: stage("safety", 1) },
    { say: "Word is you own the Market. Word is correct. I started it.", when: owns("market") },
    { say: "Gemma's got a bolt of cloth coming in. I said I'd give her a hand after breakfast.", when: morning },
    { say: "Jonah says the rain's easing off. He's been saying it for an hour.", when: rainy },
    { say: "Bruno's been telling that story about the big hand again. Ask him what he folded.", when: evening },
    { say: "Gemma asked for a copy of my route. First time I've had to draw one for a handcart.", when: heard("pablo", 4) },
  ],
  needs: [
    { say: "Is that cloth? Gemma would trade a coat for that. Just saying.", when: has("cloth") },
    { say: "The board's wide open. Fill a few orders, the Market fixes up, the Station gets its turn.", when: collecting("grocery") },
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
  friend: {
    hello: ["My favourite sure thing. How are you?", "Told the lounge you'd turn up. Somebody owes me a coin."],
    close: ["You're the one person I don't bet against."],
    home: ["You're back. I had long odds on that. Glad I took them."],
    story: ["I used to know a hundred drivers by voice. Not one ever asked how I was. You do.", "I play cards sharp and I leave early. The leaving is the skill. Most people only learn the cards."],
  },
  thanks: {
    loved: ["Now that's a winning hand. Thank you, farmer.", "Jackpot. I'm not sharing this with Bruno."],
    liked: ["Solid. I'll take it. Thanks."],
    neutral: ["Hey, a gift's a gift. Next time, bet on cheese."],
    already: "You already played your hand today. Same table tomorrow.",
  },
  recalls: {
    loved: "Odds of anyone bringing me {gift}? Long. I'd have lost that bet. Glad to.",
    first: "First thing you gave me was {gift}. I had you down as a one-time visitor. Bad odds.",
  },
  visit: {
    call: "Farmer! Pablo, at your gate. I had long odds on finding the place. I win.",
    hello: [
      "So this is where the goods come from. I'd have bet on smaller. Good for you.", { say: "Corn off this ground? I'd put money on this farm. Small money. But money.", when: has("corn") },
      { say: "Used to eat lunch with a headset on. Out here I can hear myself chew.", when: (c) => c.hour >= 12 },
    ],
  },
  gatherings: {
    planting: "I'll give you good odds on this year's harvest. I've seen who's planting.",
    river: "I'm taking bets on the boat race. Small ones. Beara's boat is the long shot.",
    harvest: "Odds of this whole town agreeing on a supper? Long. And here we are.",
    longnight: "Odds of spring coming? Even I won't take the other side of that.",
  },
  bye: ["Alright, the lounge awaits.", "Gemma's waving. Gotta haul.", "Catch you later. Odds are good.", "Stay sharp, farmer."],
};
