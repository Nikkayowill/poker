import type { Scene } from "../types";

/** Dev on his clear days: what he knows, what he is losing, and how he means to hand it on. He is never shown lost. */
export const DEV_SCENES: readonly Scene[] = [
  {
    opens: "Farmer. Inspection. Show me your hands.",
    ask: "What's the verdict?",
    beats: [
      {
        say: "Blisters in the right places. You're holding the hoe properly at last. I ran my own place for years. Corn, potatoes, and a wife who out-worked me.",
        replies: [
          { label: "Tell me about her", answer: "Not today. Today is soil." },
          { label: "Any advice?", answer: "Plenty. Start with this." },
        ],
      },
      { say: "Never plant what you can't water on your worst day. Plan for the worst day. The good ones look after themselves.", replies: [{ label: "Noted, sergeant" }] },
      { say: "Corporal. Never promote a man behind his back. Dismissed." },
    ],
  },
  {
    opens: "Sit down. I'm telling you something while I have it straight.",
    ask: "I'm sitting",
    beats: [
      {
        say: "Some days my head doesn't hold. Names go. The order of things goes. I get sharp with people who don't deserve it.",
        replies: [
          { label: "I hadn't noticed", answer: "You will. Better you hear it from me." },
          { label: "What should I do?", answer: "Good. A practical question. I knew I liked you." },
        ],
      },
      { say: "Don't argue with me on those days. Don't correct me. Sit, the way Elsie does. It passes quicker with company than with a debate.", replies: [{ label: "I can do that" }] },
      { say: "I know you can. That's why you got the briefing. Most people get the fog with no warning." },
    ],
  },
  {
    opens: "Good day today. Clear as a bell. I've been making a list.",
    ask: "What sort of list?",
    beats: [
      {
        say: "Everything I know about growing things. I talk, Luis writes. Forty pages. He spells better than I do.",
        replies: [
          { label: "Why write it now?", answer: "Because I know which way this goes. I'm not a fool." },
          { label: "Forty pages!", answer: "And I've barely started on potatoes." },
        ],
      },
      { say: "A man should hand his kit on in good order. That's not sad. That's logistics.", replies: [{ label: "Who gets the book?" }] },
      { say: "The allotments. Anybody who walks in wanting to feed themselves. And you can read over Luis's shoulder. You've earned that." },
    ],
  },
  {
    opens: "Farmer. I've planted something. Come and be impressed.",
    ask: "What did you plant?",
    beats: [
      {
        say: "An apple pip. In a pot on my sill. Luis says it goes in by the allotment gate, come spring. It won't fruit for six years.",
        replies: [
          { label: "Six years is a while", answer: "It is. That's the point of it." },
          { label: "Why an apple?", answer: "My wife's favourite. And six years is the point of it." },
        ],
      },
      { say: "I may not know that tree when it fruits. Somebody will stand there eating an apple and never know my name. Good. That's how it should work.", replies: [{ label: "I'll know your name" }] },
      { say: "Hm. Then you tell them a corporal planted it. And that he was right about the potatoes. Carry on, farmer." },
    ],
  },
];
