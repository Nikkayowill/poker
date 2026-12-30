import type { Scene } from "../types";

/** Elsie is good enough to bake for the town. She needs to find the way of doing it that suits her. */
export const ELSIE_SCENES: readonly Scene[] = [
  {
    opens: "Hi. I have a tin. I'm deciding something about the tin.",
    ask: "What's in the tin?",
    beats: [
      {
        say: "Scones. Nine of them. Eight are for counting. One is for you. You have to say what you really think.",
        replies: [
          { label: "It's perfect", answer: "Mateo says that too. He is nice to everybody, so it's hard to use." },
          { label: "A little dry?", answer: "Good. That is a useful thing to say." },
        ],
      },
      { say: "I think they need more butter. I wrote it down. Do you want to know a secret?", replies: [{ label: "Go on" }] },
      { say: "I have a diploma in baking. It's in a drawer. It says I'm good. The drawer is easier." },
    ],
  },
  {
    opens: "Hi. Can you stand on this side? The loud is on that side.",
    ask: "Are you okay?",
    beats: [
      {
        say: "Yes. I went into the bakery at eight. Everyone talked at once and the bell kept ringing. I forgot the word for flour.",
        replies: [
          { label: "That sounds hard", answer: "It was. It's better now that I've said it." },
          { label: "What did you do?", answer: "I went outside and counted bricks. Forty-one. Then I was fine." },
        ],
      },
      { say: "Mateo asked me about a job. Quietly, by the flour sacks, so nobody heard. He's careful like that. I said no very fast anyway.", replies: [{ label: "Did you mean no?" }] },
      { say: "I meant not at eight o'clock. I didn't know you could say that part.", replies: [{ label: "You could tell him" }] },
      { say: "Maybe. I'll practise. You be Mateo. No. You're not loud enough. That's good. Stay you." },
    ],
  },
  {
    opens: "I did a thing. It was four in the morning. Nobody was there. It was the best.",
    ask: "What did you do?",
    beats: [
      { say: "I told Mateo I can't do eight o'clock. He asked what I can do. I said four.", replies: [{ label: "What did he say?" }] },
      { say: "He gave me a key. He cried a bit. He does that with onions too, but there weren't any onions.", replies: [{ label: "And you baked?" }] },
      {
        say: "Forty rolls, for the shelter. A man had one. Then he had another one. He didn't say anything.",
        replies: [
          { label: "That's high praise", answer: "Yes. Two is more than words." },
          { label: "How did it feel?", answer: "Like when Biscuit sits down on you. Like that." },
        ],
      },
      { say: "I'm not ready for a counter. I might be ready for a table. A small one. Outside, where the noise can leave." },
    ],
  },
  {
    opens: "Don't look yet. Okay. Look. No, wait. Okay.",
    ask: "What am I looking at?",
    beats: [
      { say: "A card. It says Elsie's. Beara measured where it hangs. I checked the little mark four times.", replies: [{ label: "For the bakery?" }] },
      {
        say: "For my spot outside it. I start tomorrow. Mateo says I can go home whenever it gets loud. I don't think I will.",
        replies: [
          { label: "I'm proud of you", answer: "Oh. I'm going to keep that one." },
          { label: "What about the drawer?", answer: "The diploma is on the wall now. It's a bit crooked. I like it crooked." },
        ],
      },
      { say: "Pierre tried one. He only complained once. You ate the first one, so there were more. That's how it happened. I wanted you to know." },
    ],
  },
];
