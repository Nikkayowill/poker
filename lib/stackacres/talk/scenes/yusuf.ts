import type { Scene } from "../types";

/** Yusuf left a city where nobody learned how the story ended. Here he gets to tell one. */
export const YUSUF_SCENES: readonly Scene[] = [
  {
    opens: "Sit, sit. You are not hurt? Good. Then you are a guest. Eat.",
    ask: "What am I eating?",
    beats: [
      {
        say: "Pepper fish. My mother's, with one change she must never learn about. I cook when a shift is heavy. This one was heavy.",
        replies: [
          { label: "What happened?", answer: "A fall. An old man, alone two hours. He will be fine. Two hours, though." },
          { label: "It's delicious", answer: "It is the lemon. Tell no one. Eat." },
        ],
      },
      { say: "In the city I answered forty calls a day. You close a door and the radio is already speaking. You never learn how anybody's story ended.", replies: [{ label: "And here?" }] },
      { say: "Here I will see him at the Market and ask about his hip. That is the whole reason I came." },
    ],
  },
  {
    opens: "My friend. A question, as one tired person to another. How is your sleep?",
    ask: "Why do you ask?",
    beats: [
      {
        say: "Because mine is poor, and I like company. Some nights I am back in the city, on a stairwell, too late by ten minutes.",
        replies: [
          { label: "That stays with you", answer: "It does. I have stopped asking it to leave." },
          { label: "What do you do then?", answer: "I get up. I chop onions. An onion asks nothing of you." },
        ],
      },
      { say: "There were people nobody had checked on. For days, sometimes. Not bad people. Only uncounted ones.", replies: [{ label: "So you count them" }] },
      { say: "So I count them. Every bench, every boat. Rhea has her list, I have my rounds. Between us, nobody here goes two hours." },
    ],
  },
  {
    opens: "Come, you will enjoy this. I have been insulted by a chef.",
    ask: "By Pierre?",
    beats: [
      {
        say: "He tasted my pepper fish. He was silent a long time. Then he said, 'It is not wrong.' I have never been so offended, or so proud.",
        replies: [
          { label: "High praise, from him", answer: "The highest. I am having it engraved." },
          { label: "Did you taste his?", answer: "His sugo. I said, 'It is not wrong.' He nearly threw a spoon." },
        ],
      },
      { say: "We are going to cook together for the shelter. He says his kitchen, his rules. I say fine. I will simply add lemon when he is not looking.", replies: [{ label: "He'll notice" }] },
      { say: "Of course he will notice. That is the friendship." },
    ],
  },
  {
    opens: "Sit with me a moment. I had a call, and for once I want to tell the ending.",
    ask: "Tell me",
    beats: [
      {
        say: "A girl by the quay, not breathing well. Somebody saw her within a minute. Jonah, in fact. He ran for me and did not stop to find his words.",
        replies: [
          { label: "Is she all right?", answer: "She is sitting up, complaining about the soup. The best sound in medicine." },
          { label: "Within a minute?", answer: "One minute. In the city it would have been an hour." },
        ],
      },
      { say: "That is what this town is. Not a hospital. Only people who look up. It is the best medicine I have ever worked with.", replies: [{ label: "You're part of that" }] },
      { say: "So are you, my friend. You look up. I noticed it the first day. Now. Have you eaten? Sit. Eat." },
    ],
  },
];
