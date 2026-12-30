import type { Scene } from "../types";

/** Rhea took the badge so nobody with nowhere to go gets moved along. Some days she wonders if it is worth what it costs. */
export const RHEA_SCENES: readonly Scene[] = [
  {
    opens: "Walk with me a stretch? I think better moving.",
    ask: "Where are we going?",
    beats: [
      {
        say: "The round. Bridge, benches, quay. I'm not looking for trouble. I'm counting heads. Making sure everyone who was here before is here now.",
        replies: [
          { label: "And if they're not?", answer: "Then I go and find out why. Quietly." },
          { label: "That's the job?", answer: "That's my version of it." },
        ],
      },
      { say: "I grew up on this street. When I was nine, an officer moved my uncle along off that bench. Middle of winter. I remember his boots.", replies: [{ label: "So you took the badge" }] },
      { say: "So nobody with nowhere to go gets moved along by mine. That's the whole policy. It fits on a card." },
    ],
  },
  {
    opens: "Tell me something. Do I look like someone you could tell a thing to?",
    ask: "Why do you ask?",
    beats: [
      {
        say: "A lad ran when he saw the uniform. He hadn't done anything. He just ran. I stood there holding a bag of rolls like a fool.",
        replies: [
          { label: "It's the uniform", answer: "It is. And it isn't mine to take off." },
          { label: "He doesn't know you", answer: "No. And that's my work to do, not his." },
        ],
      },
      { say: "The badge opens doors and shuts mouths. Some days I'm not sure it's worth the trade.", replies: [{ label: "What keeps you in it?" }] },
      { say: "If I hand it back, somebody else wears it on this street. I know what I'd do with it. I don't know what they would." },
    ],
  },
  {
    opens: "He came back. The lad who ran.",
    ask: "What happened?",
    beats: [
      {
        say: "I'd been leaving the rolls on the wall by the bridge. Not a word. Same time every round. Six rounds.",
        replies: [
          { label: "And on the seventh?", answer: "He was sitting on the wall, eating one. Didn't run." },
          { label: "Clever", answer: "Patient. I learned it from a cat." },
        ],
      },
      { say: "We didn't talk about anything. The river. He's got a sister somewhere. That's all I know, and all I asked.", replies: [{ label: "That's a lot, for you" }] },
      { say: "It is. People think the job is questions. Mostly it's being in the same place at the same time until somebody believes you." },
    ],
  },
  {
    opens: "I want to show you something. It's not much. It's a list.",
    ask: "A list of what?",
    beats: [
      {
        say: "Names. Everyone who sleeps rough on my round, or ever did. I started it my first week. Forty-one names.",
        replies: [
          { label: "How many are left?", answer: "Nine still out. I know where each one is, any hour you ask." },
          { label: "Why keep it?", answer: "So somebody has them written down. Everyone should be on somebody's list." },
        ],
      },
      { say: "The lad's on it. With a line through. He's got a bed at the shelter, and he's stacking shelves for Quinn.", replies: [{ label: "You did that" }] },
      { say: "He did that. I stood on a bridge with bread. But I'll tell you what. It's a good day to wear this uniform." },
    ],
  },
];
