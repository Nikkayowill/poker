import type { Scene } from "../types";

/** Luis picked other people's harvests for twenty years and never saw what he planted come up. Here he stays to see. */
export const LUIS_SCENES: readonly Scene[] = [
  {
    opens: "Ah, good. Hold out your hand. No, flat. Like you are feeding a horse.",
    ask: "What's this?",
    beats: [
      {
        say: "Bean seed. Feel the weight? Now this one. Lighter. That one will not grow. You can know it before you waste the ground.",
        replies: [
          { label: "Who taught you?", answer: "A foreman, in a field I never saw again." },
          { label: "I can't tell", answer: "You will. Ten minutes. Everything good takes ten minutes to begin." },
        ],
      },
      { say: "Twenty years I picked other people's harvests. Peaches, then lettuce, then apples, north with the weather. I never once ate from a tree I planted.", replies: [{ label: "Never once?" }] },
      { say: "Not once. You plant, you move on, somebody else eats. So. Here, I stay to see what comes up." },
    ],
  },
  {
    opens: "Come and see my shame. I am hiding it behind the compost.",
    ask: "Your shame?",
    beats: [
      {
        say: "A lemon tree. In this climate! It should be dead. I carry it inside every cold night like a baby. Dev says I am soft in the head.",
        replies: [
          { label: "Why a lemon tree?", answer: "My mother had one, by a door I left at sixteen." },
          { label: "Is it growing?", answer: "Four leaves. I have counted them more often than is dignified." },
        ],
      },
      {
        say: "On the road you own what fits in one bag. A tree does not fit in a bag. That is exactly why I wanted one.",
        replies: [
          { label: "Where does it sleep?", answer: "Beside my bed. I have to climb over it to get up." },
          { label: "Can I hold it?", answer: "Yes. Both hands under the pot, please." },
        ],
      },
      { say: "See that new leaf? I caught Dev measuring it yesterday. Do not tell him it has a name." },
    ],
  },
  {
    opens: "A boy asked me if the tomatoes were free. I did not know how to answer.",
    ask: "What did you say?",
    beats: [
      {
        say: "I said, they are not free, they cost ten minutes. I showed him how to pinch out the side shoots. He did the whole row.",
        replies: [
          { label: "Did he take some?", answer: "A bagful. He earned them. He walked taller with that bag than I have seen men walk with a wage." },
          { label: "Ten minutes again", answer: "Always ten minutes. It is my whole philosophy. It is not much, but it is portable." },
        ],
      },
      { say: "When I was his age a farmer gave me food, and I could not look at him. A gift can be heavy. Work is lighter to carry home.", replies: [{ label: "So you give work" }] },
      { say: "I give ten minutes of it. Then the food is theirs, and nobody owes anybody. That is how you feed proud people." },
    ],
  },
  {
    opens: "Come. Quickly, quietly. Something has happened behind the compost.",
    ask: "The lemon tree?",
    beats: [
      {
        say: "A flower. One. White. I have stood in ten thousand orchards, and I have never been so stupid about one flower.",
        replies: [
          { label: "That's wonderful", answer: "It is one flower. It is everything." },
          { label: "Will there be a lemon?", answer: "Perhaps one. Small and sour. I will be unbearable about it." },
        ],
      },
      {
        say: "You understand what it means. It means I was here to plant it, and I am still here to see it. I have never had both.",
        replies: [
          { label: "May I smell it?", answer: "Here. Come close. It smells just like the ones by my mother's door." },
          { label: "Shall I get Dev?", answer: "In a minute. I would like a little longer with it." },
        ],
      },
      {
        say: "If we get a lemon, what shall we do with it?",
        replies: [
          { label: "Share it with Dev", answer: "He will want the seeds. I know him." },
          { label: "How did your mum use it?", answer: "She grated the peel into the rice pudding." },
        ],
      },
      { say: "I want the first slice. Even if it is sour." },
    ],
  },
];
