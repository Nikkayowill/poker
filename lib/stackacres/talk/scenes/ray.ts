import type { Scene } from "../types";

/** Ray lets the farmer in, a job at a time, and at last hands over the one he kept for himself. */
export const RAY_SCENES: readonly Scene[] = [
  {
    opens: "Got a minute? Stand here by me. Don't talk yet.",
    ask: "What are we doing?",
    beats: [
      {
        say: "Listening. Stock will tell you everything, if you hush long enough to hear it.",
        replies: [
          { label: "What do you listen for?", answer: "Hens settling. One goes quiet when the grain hits the pan, you check on her." },
          { label: "I don't hear a thing", answer: "Good. Means nothing's wrong. That's the whole trick." },
        ],
      },
      { say: "My father did this every day of his life, back in Preston. Feed them before you feed yourself. Then stand still and listen.", replies: [{ label: "He sounds like you" }] },
      { say: "Mm. He was louder. Go on, now. You'll hear it yourself, next time you stop long enough." },
    ],
  },
  {
    opens: "You didn't hear that. Whatever you heard, you didn't.",
    ask: "Was that singing?",
    beats: [
      {
        say: "Bass part. Sunday's hymn. I run it past the cows first. They don't flatter a man.",
        replies: [
          { label: "Sing a bit more", answer: "No." },
          { label: "What did the cows think?", answer: "One left. I've had worse reviews." },
        ],
      },
      {
        say: "My mother sang in the choir back home. Front row. I stood behind her and learned where the low notes lived.",
        replies: [
          { label: "Could she hear you?", answer: "Mm. If I missed a note she'd reach back and tap my knee." },
          { label: "What did she sing?", answer: "Alto. I can still pick her part out." },
        ],
      },
      { say: "I still go on Sundays. Umar says I'm flat on the high part. He's right. Don't you tell him." },
    ],
  },
  {
    opens: "Sit a minute. I've a thing to say, and I'll only manage it the once.",
    ask: "I'm listening",
    beats: [
      {
        say: "Before you came, I'd made up my mind to let the back fields go. Had the letter written. I couldn't lift what I used to.",
        replies: [
          { label: "You never said", answer: "I don't, as a rule." },
          { label: "What stopped you?", answer: "You're about to hear it. Patience." },
        ],
      },
      { say: "Then you stepped off that bus. Green as grass. Wrong boots. And you stayed.", replies: [{ label: "My boots were fine" }] },
      { say: "They were not. But you learned. I lean on you more than I let on. There. It's said. Don't make me say it twice." },
    ],
  },
  {
    opens: "There's one job on this farm I've never handed to anybody.",
    ask: "Which job?",
    beats: [
      {
        say: "The call. Brings every animal on the place in from the far end. It was my father's. His father's before him.",
        replies: [
          { label: "Show me", answer: "Hush, then." },
          { label: "Why never teach it?", answer: "Nobody stayed long enough to be worth the breath." },
        ],
      },
      {
        say: "Low, then up at the end. Like you're asking a question you already know the answer to. Now you.",
        replies: [
          { label: "Try it alone", answer: "Too high. Start down here." },
          { label: "Sing it with me", answer: "Mm. You kept going when I stopped. Good." },
        ],
      },
      {
        say: "Picture that little hen by the fence. She's turned round. Give her the end of it again.",
        replies: [
          { label: "Let the note rise", answer: "Mm. That'll bring her running." },
          { label: "Wait for Ray's nod", answer: "Now. She'd be halfway here." },
        ],
      },
      { say: "That's it. It's yours now, the call and all the rest. I couldn't have picked better." },
    ],
  },
];
