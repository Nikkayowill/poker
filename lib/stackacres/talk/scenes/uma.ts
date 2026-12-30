import type { Scene } from "../types";

/** Umar (stored as `uma`) taught that history is what happened to other people. He starts writing some of his own. */
export const UMA_SCENES: readonly Scene[] = [
  {
    opens: "Ah. Sit, if you have a moment. I am pressing a leaf, and it requires a witness.",
    ask: "Pressing a leaf?",
    beats: [
      {
        say: "From the old tree by the gate. One each autumn since I came here. The notebook is getting fat. So am I. We suit each other.",
        replies: [
          { label: "Why keep leaves?", answer: "A date is a fact. A leaf is evidence." },
          { label: "May I see it?", answer: "You may see the leaves. The margins are private." },
        ],
      },
      { say: "I taught history to twelve-year-olds. They wished to know only two things. Who won, and when is lunch. I respected the second question more.", replies: [{ label: "Why did you stop?" }] },
      { say: "That is a longer page. Another day. The leaf is flat now. Thank you for witnessing." },
    ],
  },
  {
    opens: "You asked me once why I stopped teaching. I find I can answer now.",
    ask: "Only if you want to",
    beats: [
      {
        say: "My wife, Miriam. She was ill for a year, and I taught through all of it. Dates, treaties. I was so careful to be where I was expected.",
        replies: [
          { label: "I'm sorry, Umar", answer: "Thank you. It is an old sorrow now. It has good manners." },
          { label: "And afterwards?", answer: "Afterwards I stood before thirty children and could not remember why any of it mattered." },
        ],
      },
      { say: "So I came to sweep a church. People think that a small thing to do with a life. It is the first work I ever did slowly.", replies: [{ label: "Does it help?" }] },
      { say: "Sweeping does not help. It simply does not hurt. After a time, that becomes the same thing." },
    ],
  },
  {
    opens: "Come down to the basement. Mind your head. I have done something rash with soup.",
    ask: "With soup?",
    beats: [
      {
        say: "Forty bowls, for anyone who came. I expected twelve people. Do you know how many came?",
        replies: [
          { label: "Forty?", answer: "Sixty-one. We watered it twice. Nobody complained. Pierre winced." },
          { label: "Not enough?", answer: "Too many! Sixty-one. We watered it twice. Pierre winced." },
        ],
      },
      { say: "Miriam always said a kitchen is a church with better attendance. I thought it was a joke. It was a floor plan.", replies: [{ label: "She'd be pleased" }] },
      { say: "She would be insufferable. She was always right early. I am only ever right late. But I get there." },
    ],
  },
  {
    opens: "I have a page to read you. It is the first I have written, rather than pressed.",
    ask: "I'd be honoured",
    beats: [
      {
        say: "'This year the basement fed sixty on a slow day. The tenor was flat and the bass forgave him. A farmer came to the gate, and kept coming.'",
        replies: [
          { label: "That's me", answer: "It is. You are in the history now. I checked the spelling." },
          { label: "The tenor was flat?", answer: "Ray insists. I have recorded his opinion, with a footnote." },
        ],
      },
      { say: "For thirty years I taught that history is what happened to other people, long ago. I was wrong. It is whoever comes to the gate.", replies: [{ label: "What comes next?" }] },
      { say: "A blank page. For the first time in a long while, that does not frighten me. Tea? I know how you take it. It is in the notebook." },
    ],
  },
];
