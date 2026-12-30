import type { Scene } from "../types";

/** Pablo prices everything. It takes him a while to find the column for what this town is worth to him. */
export const PABLO_SCENES: readonly Scene[] = [
  {
    opens: "Farmer. Sit. I'll give you three to one you can't guess what I used to do.",
    ask: "Card dealer?",
    beats: [
      {
        say: "Ha. Freight dispatch. Forty trucks, six states, one headset. I knew where every load was, to the mile.",
        replies: [
          { label: "That's some memory", answer: "It's not memory. It's arithmetic that cares." },
          { label: "What happened to it?", answer: "Patience. I'm telling it in order." },
        ],
      },
      { say: "The company folded by email. Eleven years, and I found out the same minute as the drivers.", replies: [{ label: "That's cold" }] },
      { say: "Cold's a number like any other. I'd priced it in. What I hadn't priced was how quiet a headset gets." },
    ],
  },
  {
    opens: "Want to know the real odds on me? Not the ones I give the lounge.",
    ask: "Go on",
    beats: [
      {
        say: "I owe four months' back rent from before I got here. I pay it down out of what I win. Small stakes, strict limits. Slowest plan on earth.",
        replies: [
          { label: "Why not faster?", answer: "Because the fast way is how every other fella at the table lost his shirt." },
          { label: "How long left?", answer: "Fourteen months, at this rate. I have it on a napkin." },
        ],
      },
      { say: "People see cards and think I'm chasing something. I'm not chasing. I'm walking. Very slowly. In the right direction.", replies: [{ label: "That's the smart bet" }] },
      { say: "It's the only bet. Everything else is entertainment." },
    ],
  },
  {
    opens: "I turned down a job. Before you say anything, hear the numbers.",
    ask: "I'm listening",
    beats: [
      {
        say: "Dispatch again. A city firm. Good money. I'd clear the rent in three months, not fourteen.",
        replies: [
          { label: "So why say no?", answer: "That's what I've been pricing." },
          { label: "That's a big number", answer: "It is. It's also not the only column." },
        ],
      },
      { say: "Here's the other column. Gemma needs her cloth hauled. Jonah needs somebody to lose to. The lounge needs a man who remembers everyone's usual.", replies: [{ label: "Those count?" }] },
      { say: "They never used to. Nobody on a headset ever asked how I was. Here, three people ask before noon. You can't put that on a napkin. I tried." },
    ],
  },
  {
    opens: "Farmer. Look at this napkin. Read me the bottom line.",
    ask: "It says zero",
    beats: [
      {
        say: "Zero. Paid. The last of it's gone. Slow as I said, and not one day slower.",
        replies: [
          { label: "Congratulations!", answer: "Thank you. I've wanted to hear that out loud." },
          { label: "How do you feel?", answer: "Lighter. And oddly short of things to do." },
        ],
      },
      { say: "Thing is, I kept the limits. Same small stakes. I thought I'd raise them once I was clear. Turns out I don't want to.", replies: [{ label: "So what now?" }] },
      { say: "Now I teach Jonah to count cards, badly, and I run Gemma's deliveries to a proper schedule. Forty trucks, down to one handcart. Best route I ever ran." },
    ],
  },
];
