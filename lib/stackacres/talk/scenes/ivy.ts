import type { Scene } from "../types";

/** Beara (stored as `ivy`) has drawn a hundred things and built none. She builds one, and decides where she belongs. */
export const IVY_SCENES: readonly Scene[] = [
  {
    opens: "Oh good, a brain! Quick. I need one that isn't mine.",
    ask: "What's the problem?",
    beats: [
      {
        say: "Water. It always wants the low corner of the allotments, and Luis's beans are IN the low corner. Where would you send it?",
        replies: [
          { label: "Dig a channel", answer: "Yes! That's what I drew. Four times." },
          { label: "Move the beans?", answer: "Ha! Luis would cry. No, we move the water. I drew it four times." },
        ],
      },
      { say: "Here's the secret, though. I've drawn a hundred of these. I've never built one. Not one real thing.", replies: [{ label: "So build this one" }] },
      { say: "Don't say it like it's easy! ...Is it easy? Oh no. Now I can't think about anything else." },
    ],
  },
  {
    opens: "Hi! I'm fine. I'm being weird, aren't I. I got a letter.",
    ask: "Good news or bad?",
    beats: [
      {
        say: "Good! That's the problem. A firm in the city. A glass tower, real projects, a desk with my name on it. Everyone says I should want it.",
        replies: [
          { label: "Do you want it?", answer: "I want to want it. That's different, isn't it." },
          { label: "Congratulations!", answer: "Thank you! Say it again in a month. I might feel it by then." },
        ],
      },
      { say: "My professor says a town this size is too small to bother with. But a drain here keeps somebody's supper dry. Nobody in a tower ever meets the supper.", replies: [{ label: "What does Ray say?" }] },
      { say: "Ray said 'Mm.' Then he handed me a shovel. I think that was advice." },
    ],
  },
  {
    opens: "You have to come and see. No, I'll tell you. No. Both.",
    ask: "What happened?",
    beats: [
      {
        say: "The first hard rain came, and my channel at the allotments held. The water went exactly where I told it to.",
        replies: [
          { label: "You built it!", answer: "I BUILT it. With a shovel, and Luis, and Dev shouting directions." },
          { label: "And the beans?", answer: "Dry! Smug, even. Luis hugged a bean pole." },
        ],
      },
      { say: "I stood out in the rain for an hour, just watching it work. Nobody claps for a drain. I clapped.", replies: [{ label: "I'd have clapped too" }] },
      { say: "I know you would. That's why you're the one I ran to tell." },
    ],
  },
  {
    opens: "I wrote back to the firm. I've been carrying the answer around, waiting to tell you.",
    ask: "What did you say?",
    beats: [
      {
        say: "No, thank you. Very politely. It took four drafts. One had a diagram.",
        replies: [
          { label: "Are you sure?", answer: "For once, yes. I checked my working." },
          { label: "Good for you", answer: "It is good for me! That's the part that surprised me." },
        ],
      },
      { say: "I'm writing my final paper on this town. Small places, built properly. The shelter, the Market, one very good drain.", replies: [{ label: "And after the paper?" }] },
      { say: "Then I stay and build the rest of what I drew. Somebody has to. It turns out I'd like it to be me. Don't tell Ray I got soppy." },
    ],
  },
];
