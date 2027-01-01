import type { Scene } from "../types";

/** Gemma made ten thousand of a thing for nobody. Now she makes one of a thing for somebody. */
export const GEMMA_SCENES: readonly Scene[] = [
  {
    opens: "Stand still. No, stiller. I'm measuring you whether you like it or not.",
    ask: "What for?",
    beats: [
      {
        say: "Nothing yet. I measure everyone. Twenty years on a factory line I measured cuffs. Ten thousand cuffs a week, all the same.",
        replies: [
          { label: "What happened there?", answer: "They moved it overseas. They gave us a cake." },
          { label: "That's a lot of cuffs", answer: "It was. Then one day it was none." },
        ],
      },
      { say: "I walked out with one sewing machine they were going to scrap. I mended my own coat that winter, because I couldn't buy one.", replies: [{ label: "And then others'" }] },
      { say: "Then the neighbour's. Then her boy's. That's all a business is, love. One coat you couldn't not fix." },
    ],
  },
  {
    opens: "Come and look at this lining. Tell me what you see.",
    ask: "Just a lining?",
    beats: [
      {
        say: "Look closer. There. A pocket nobody finds unless they know. Every coat for the shelter gets one.",
        replies: [
          { label: "What's it for?", answer: "Whatever a person needs to keep. A photo. A key. A few coins." },
          { label: "That's clever", answer: "It's not clever. It's manners." },
        ],
      },
      {
        say: "When you've nothing, people go through your things. Kindly, mostly. Still. Everyone should own one place nobody looks.",
        replies: [
          { label: "How do they find it?", answer: "I show them at the fitting, once we're alone." },
          { label: "I won't tell anyone", answer: "Good. Some of them share a room." },
        ],
      },
      { say: "I needed one myself that winter. I used to sleep with my key in my sock." },
    ],
  },
  {
    opens: "I've a suit on the stand and I can't get the shoulders right. Talk to me while I pin.",
    ask: "Whose suit is it?",
    beats: [
      {
        say: "A lad with an interview. His first in three years. He stands like he's apologising for the room.",
        replies: [
          { label: "Can a suit fix that?", answer: "No. But it can hold him up while he fixes it." },
          { label: "What do you tell him?", answer: "Stand up straight, we're getting you hired. Then I pin like I mean it." },
        ],
      },
      { say: "Seven people from this town have got work wearing something I made. I keep count. Pablo says the odds were against every one.", replies: [{ label: "Seven and counting" }] },
      { say: "And counting. Hand me that chalk. No, the blue. You're hopeless. Stay anyway." },
    ],
  },
  {
    opens: "Shut your eyes. Hold your arms out. Don't argue with me.",
    ask: "What is it, Gemma?",
    beats: [
      {
        say: "The lad got the job. He came back to tell me, and he stood up straight to do it. I cried on the chalk.",
        replies: [
          { label: "That's eight, then", answer: "Eight. I wrote it on the wall." },
          { label: "You earned that", answer: "He earned it. I only held the shoulders." },
        ],
      },
      {
        say: "It set me thinking. The factory made ten thousand of a thing for nobody. I make one of a thing for somebody. I'd not go back for double.",
        replies: [
          { label: "My arms are getting sore", answer: "Oh, love. Put them down." },
          { label: "You measured me before", answer: "You had a jumper on. Drop your arms." },
        ],
      },
      {
        say: "Your cuff rides up when you reach. Where do you want it to sit?",
        replies: [
          { label: "I get my hands wet", answer: "Right. I'll pin it above the wrist bone." },
          { label: "My wrists get cold", answer: "Long, then. Here, put your thumb through this loop." },
        ],
      },
      { say: "Now try reaching up. There. See how much better that is?" },
    ],
  },
];
