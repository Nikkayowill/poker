import type { Scene } from "../types";

/** Ada keeps a bag packed. This is how she comes to unpack it. What she lost is hers to name, and she doesn't. */
export const ADA_SCENES: readonly Scene[] = [
  {
    opens: "What. You're staring. ...Fine. Sit. I'm not sharing the bench, I'm lending it.",
    ask: "What's in the bag?",
    beats: [
      {
        say: "Everything. I keep it packed. You never know when a place stops being yours.",
        replies: [
          { label: "That sounds tiring", answer: "It's not tiring. It's fast. Different thing." },
          { label: "Smart", answer: "Yeah. Don't agree with me. It's weird." },
        ],
      },
      {
        say: "I've had eleven addresses. I can pack in four minutes. I timed it.",
        replies: [
          { label: "I'll move over", answer: "Thanks. I like this end. I can see who's coming." },
          { label: "Want the bench back?", answer: "No. You can stay." },
        ],
      },
      { say: "Can we just sit a bit? Without talking?" },
    ],
  },
  {
    opens: "Okay. Question. And you can't tell Rhea I asked.",
    ask: "Ask me",
    beats: [
      {
        say: "If somebody was bad to you. Like, really bad. And then they're gone. Are you allowed to miss them?",
        replies: [
          { label: "Yes. Both are true", answer: "...Okay." },
          { label: "Who was it?", answer: "Nope. Not that. Just the question." },
        ],
      },
      { say: "Because I'm so mad at him I can't breathe sometimes. And then I hear a song he liked and I'm just sad. Like an idiot.", replies: [{ label: "You're not an idiot" }] },
      { say: "Umar said grief isn't a vote. You don't have to get one answer. He's so annoying when he's right. Don't tell him either." },
    ],
  },
  {
    opens: "I unpacked the bag.",
    ask: "All of it?",
    beats: [
      {
        say: "All of it. There's a drawer. Gemma gave me hangers like it was nothing. I have HANGERS.",
        replies: [
          { label: "How does it feel?", answer: "Bad. Good. Like standing on ice that's probably fine." },
          { label: "That's a big deal", answer: "Don't make it one. ...It kind of is." },
        ],
      },
      { say: "I repacked it, after. Twice. Then I got tired and went to sleep. And nothing happened.", replies: [{ label: "Nothing had to" }] },
      { say: "Yeah. That's the part I'm getting used to." },
    ],
  },
  {
    opens: "Kito asked me to help with the little kids on the green. Me. I told him he's lost it.",
    ask: "And did you go?",
    beats: [
      {
        say: "Obviously I went. There was this one kid who wouldn't do anything. Just stood by the fence with her bag on.",
        replies: [
          { label: "What did you do?", answer: "Stood next to her. Said nothing. It's what you did with me." },
          { label: "Sounds familiar", answer: "Shut up. Yes. I stood next to her and said nothing. Like you did." },
        ],
      },
      {
        say: "By the end she'd put the bag down. She didn't let go of the strap. But it was on the ground.",
        replies: [
          { label: "Did she say anything?", answer: "She whispered her name. I had to bend down." },
          { label: "Did you play?", answer: "A bit. We rolled a ball back and forth along the fence." },
        ],
      },
      {
        say: "I told her I'd be there tomorrow. So now I've got to get up early.",
        replies: [
          { label: "I'll save your bench", answer: "The end where I can see who's coming, okay?" },
          { label: "You sound pleased", answer: "Yeah. I was hoping she'd ask me back." },
        ],
      },
      { say: "I'm staying, by the way. In this town. I decided." },
    ],
  },
];
