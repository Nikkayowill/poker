import type { Scene } from "../types";

/** Kito (stored as `kiko`) left one life behind and is building another. He finds he can carry both. */
export const KIKO_SCENES: readonly Scene[] = [
  {
    opens: "My friend. Stand with me. I am doing nothing, and I am doing it properly.",
    ask: "Doing nothing?",
    beats: [
      {
        say: "Rest is part of the training. Back home I had forty people who did not believe this. I made them sit. Grown men, sulking on the floor.",
        replies: [
          { label: "You ran a gym?", answer: "A good one. People came from far." },
          { label: "I'm bad at resting", answer: "I can see this. We will work on it." },
        ],
      },
      { say: "I left it in one night, with one bag. I do not tell this for pity. I tell it because you asked how I am, and you waited for the answer.", replies: [{ label: "Why did you leave?" }] },
      { say: "Another day, my friend. One rep at a time. Today, we rest." },
    ],
  },
  {
    opens: "A letter came. From my sister. Look, look. Five drawings.",
    ask: "Who drew them?",
    beats: [
      {
        say: "Her children. My five. This one is me, lifting a house. This one is also me, I think. Or a goat.",
        replies: [
          { label: "You must miss them", answer: "Every hour. I have stopped pretending otherwise." },
          { label: "Definitely a goat", answer: "Ha! Yes. A strong goat. I accept it." },
        ],
      },
      { say: "When I had to go, I sold everything I had built. All of it went to her. I kept five hundred dollars and my shoes.", replies: [{ label: "You gave it all away?" }] },
      { say: "I did not give it away. I put it where it mattered. There is a difference, and it lets me sleep." },
    ],
  },
  {
    opens: "A man at the Market knew my face. From the old posters. He said, you were somebody.",
    ask: "What did you say?",
    beats: [
      {
        say: "I said, I am still somebody. He was embarrassed. I was not kind about it. I should have been kind.",
        replies: [
          { label: "You weren't wrong", answer: "No. But right is not the same as kind." },
          { label: "Did it hurt?", answer: "Yes. More than a pulled muscle. Less than I feared." },
        ],
      },
      { say: "Here is what I know. Fame was a coat. This, the green, Ada frowning at a push-up, Bruno pretending to jog. This is the body under the coat.", replies: [{ label: "Which do you prefer?" }] },
      { say: "The body, my friend. Always the body. Coats come and go." },
    ],
  },
  {
    opens: "My friend! Stand tall. I have news, and it requires good posture.",
    ask: "What's the news?",
    beats: [
      {
        say: "My sister writes that the eldest has started a running club. Eleven children. She makes them rest. They sulk on the floor.",
        replies: [
          { label: "Like uncle, like niece", answer: "Exactly like! I wept. With good posture." },
          { label: "You taught her that", answer: "From across an ocean. Imagine it." },
        ],
      },
      { say: "I thought I had left my life behind. But it went on without me, in the right direction. And a new one began here.", replies: [{ label: "Two lives, then" }] },
      { say: "Two. And I am strong enough to carry both. You helped me learn this. One rep, one day. Thank you, my friend." },
    ],
  },
];
