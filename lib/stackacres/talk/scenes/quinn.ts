import type { Scene } from "../types";

/** Quinn left a supermarket that threw food away. She runs the Market thin on purpose, and wonders how long she can. */
export const QUINN_SCENES: readonly Scene[] = [
  {
    opens: "Good, you're here. Hold this clipboard. Don't read it. Fine, read it.",
    ask: "What am I reading?",
    beats: [
      {
        say: "Everything this town ate last week, by the item. I can tell you who's running short before they know it themselves.",
        replies: [
          { label: "Isn't that nosy?", answer: "It's the opposite. Nobody has to ask me for anything." },
          { label: "That's impressive", answer: "It's a list. A list is just paying attention, written down." },
        ],
      },
      { say: "When one household runs low on eggs, I 'find' a tray that's near its date. Marked down. Funny how often that happens.", replies: [{ label: "You plan that" }] },
      { say: "I have no idea what you mean. Give me my clipboard." },
    ],
  },
  {
    opens: "You've three minutes? I'm going to tell you about a skip.",
    ask: "A skip?",
    beats: [
      {
        say: "Behind the supermarket I used to manage. Every night we filled it. Bread, fruit, whole chickens. Then we poured bleach over it. Company policy.",
        replies: [
          { label: "Bleach? Why?", answer: "So nobody could take it. Liability, they said." },
          { label: "That's obscene", answer: "That's the word I used. In a meeting. It went badly." },
        ],
      },
      { say: "A family used to wait across the road, every night. I knew their order by heart. And I poured the bleach anyway. For four years.", replies: [{ label: "And then you quit" }] },
      { say: "One night I didn't pour it. I carried the bread across the road myself. I was let go within the week. Best review I ever earned." },
    ],
  },
  {
    opens: "I need a second opinion, and you're the only one I'd ask. That's not a compliment. Yes it is.",
    ask: "What's the problem?",
    beats: [
      {
        say: "The books. If I charged what the big stores charge, the Market would be comfortable. I'd sleep. I'd fix the cold room.",
        replies: [
          { label: "But you won't", answer: "I keep nearly doing it. That's what worries me." },
          { label: "How short are you?", answer: "Not ruin. Just thin. Thin every single week." },
        ],
      },
      { say: "A woman paid me in coins, counted out exactly. She didn't have to put anything back. First time this month. That's the whole point of the place.", replies: [{ label: "Then there's your answer" }] },
      { say: "It is. I knew it was. I needed somebody else to see the sum. Thank you. That one stays off the clipboard." },
    ],
  },
  {
    opens: "Put the clipboard down, Quinn. Sorry. Talking to myself. I've something to show you.",
    ask: "What is it?",
    beats: [
      {
        say: "A new column. I've never had this one. It says 'spare'. As in, the Market had some left over. On purpose.",
        replies: [
          { label: "How did you manage?", answer: "A hundred small things. Luis's boxes. Bruno's sums. Good neighbours." },
          { label: "What's it for?", answer: "That's the good part." },
        ],
      },
      { say: "I've hired someone. Part time, stacking. A lad Rhea sent me. He counted the tins twice without being asked. I nearly wept on the beans.", replies: [{ label: "That's what it's for" }] },
      { say: "That's what it's for. Fair prices on one side of the till, a fair wage on the other. I've wanted that sentence for nine years. Now go on, I've a column to fill." },
    ],
  },
];
