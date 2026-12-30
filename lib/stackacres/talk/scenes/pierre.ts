import type { Scene } from "../types";

/** Pierre lost a restaurant and, for a while, himself. He cooks his way back, one plate at a time. */
export const PIERRE_SCENES: readonly Scene[] = [
  {
    opens: "You. Come. Taste this, and do not be polite.",
    ask: "What is it?",
    beats: [
      {
        say: "Sugo. My nonna's. Six hours, three ingredients, no shortcuts. I have not made it in a very long time.",
        replies: [
          { label: "It's wonderful", answer: "It is. I know it is. That is the problem." },
          { label: "Needs more salt", answer: "Ha! Somebody honest. It does not, but I respect you." },
        ],
      },
      { say: "The last pot of this I made was the night my restaurant closed. I ate it alone, standing up, off the spoon.", replies: [{ label: "Why make it now?" }] },
      { say: "Because somebody keeps bringing me good things and expecting a cook. Allora. Here is the cook. A little rusty." },
    ],
  },
  {
    opens: "Sit. You want to know about the restaurant. Everybody wants to know. You, I will tell.",
    ask: "What happened to it?",
    beats: [
      { say: "I had a good job. Head chef, a white jacket, my name on the menu in small letters. I wanted it over the door in big ones.", replies: [{ label: "So you opened one" }] },
      {
        say: "I could cook anything. I could not read a ledger. I hired three people where I needed eight, because I trusted no hands but mine.",
        replies: [
          { label: "That's a lot to carry", answer: "It was my pride that was heavy. The pans were fine." },
          { label: "And it closed?", answer: "In fourteen months. Full every Saturday, and still it closed." },
        ],
      },
      { say: "A kitchen is not a chef. It is people. I learned it the expensive way. Now you know more than my bank did." },
    ],
  },
  {
    opens: "Today is a hard day. I tell you so you do not think it is you.",
    ask: "What makes it hard?",
    beats: [
      {
        say: "After the restaurant, I stopped cooking. I played cards with money I did not have. I smoked until food tasted of nothing. A chef who cannot taste.",
        replies: [
          { label: "How did you stop?", answer: "I have not stopped stopping. It is every day." },
          { label: "I'm glad you told me", answer: "Hm. So am I. Do not make a face about it." },
        ],
      },
      { say: "A man told me, cook one meal for one person. Not a menu. One plate. So I did. Then two.", replies: [{ label: "Who was the first?" }] },
      { say: "Ray. Eggs. He said 'Mm' and held out the plate for more. It was the best review of my life." },
    ],
  },
  {
    opens: "Look at my hands. Go on. Steady? Tell me they are steady.",
    ask: "What did you do?",
    beats: [
      {
        say: "I cooked for the shelter. Twelve plates. The sugo, and bread from Mateo. I have served two hundred in a night, and I was never so afraid as for these twelve.",
        replies: [
          { label: "How did it go?", answer: "Nobody sent one back. One man wiped his plate with the bread. I had to step outside a minute." },
          { label: "You were afraid?", answer: "Terrified. And nobody sent one back. One man wiped his plate with the bread." },
        ],
      },
      { say: "After, I wrote a menu. The first in years. Five dishes. At the bottom I signed it. Small letters.", replies: [{ label: "Small is a start" }] },
      { say: "Sì. Small letters over a full table. Better than big letters over an empty room. You believed in the cook before the cook did. Grazie." },
    ],
  },
];
