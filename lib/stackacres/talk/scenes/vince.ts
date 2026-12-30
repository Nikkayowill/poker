import type { Scene } from "../types";

/** Why Vince checks everybody's smoke alarm. */
export const VINCE_SCENES: readonly Scene[] = [
  {
    opens: "Kid. Quick question. When'd you last look behind your stove?",
    ask: "Behind it?",
    beats: [
      {
        say: "Behind it. Nobody looks. Wires, dust, a mouse with plans.",
        replies: [
          { label: "I'll check tonight", answer: "Good. Tonight. Not \"tonight\"." },
          { label: "Why do you ask?", answer: "I ask everybody. That's not why, though." },
        ],
      },
      { say: "Mine started behind the stove. My family's house. Eleven years back. A wire no thicker than a bootlace.", replies: [{ label: "Was anyone hurt?" }] },
      { say: "No. Everybody got out. People say that like it's the end of the story. Go on. Look behind your stove." },
    ],
  },
  {
    opens: "You ever count things, kid? I count batteries.",
    ask: "Why batteries?",
    beats: [
      {
        say: "Forty homes in this town. I keep a list. Who's got an alarm. Who's got a dead one and a good excuse.",
        replies: [
          { label: "That's a lot of homes", answer: "It's a lot of stairs." },
          { label: "Who pays for them?", answer: "Don't worry about who pays. Fine. Me." },
        ],
      },
      {
        say: "My alarm was fine, back then. I'd taken the battery out. For a torch. Meant to put it back.",
        replies: [
          { label: "I'm sorry, Vince", answer: "Yeah. Me too, kid." },
          { label: "You couldn't know", answer: "I could. That was the job." },
        ],
      },
      { say: "Never told anybody that. Ray thinks it was the wiring. It was. It was also me. Anyway. Check your batteries." },
    ],
  },
  {
    opens: "I did something dumb. I told Ray.",
    ask: "About the battery?",
    beats: [
      { say: "About the battery. We were looking at an engine. It's easier to talk to an engine.", replies: [{ label: "What did he say?" }] },
      { say: "Nothing, for about a minute. Then he says everybody's left something undone. Then he passes me a spanner.", replies: [{ label: "That sounds like Ray" }] },
      { say: "Eleven years I carried that. He helped me put it down in a minute. Don't tell him he's good at it. He'll stop.", replies: [{ label: "Your secret's safe" }] },
      { say: "It's not a secret now, kid. That's the thing. It's lighter." },
    ],
  },
  {
    opens: "List's done, kid. Every line of it.",
    ask: "All forty homes?",
    beats: [
      { say: "All forty. Beara came round with her clipboard for the last dozen. Mabel made me stay for tea. Three times.", replies: [{ label: "Who was the last one?" }] },
      {
        say: "Me. I never put one up after the fire. Every night I'd look at the empty hook and walk past it.",
        replies: [
          { label: "I could help you", answer: "Did it last night. Stood on a chair like an idiot. But thanks. I mean it." },
          { label: "And now?", answer: "Now it's up. Pressed the button. Loudest thing I ever heard. Beautiful." },
        ],
      },
      { say: "Then I slept right through. First time in eleven years. I wanted to tell you before I told anybody." },
    ],
  },
];
