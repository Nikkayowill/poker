import type { Scene } from "../types";

/** Mateo (stored as `maya`) thinks the bakery is him. It takes falling asleep in the dough to learn it is the bread. */
export const MAYA_SCENES: readonly Scene[] = [
  {
    opens: "You! Sit! No, stand, there's flour on that. Here. Eat this and tell me a secret.",
    ask: "What kind of secret?",
    beats: [
      {
        say: "Any! I trade. Bread for secrets. It was my grandmother's rule. Fine, I go first. I am terrified of this oven.",
        replies: [
          { label: "Of the oven?", answer: "She is sixty years old and she hates me. Every dawn we negotiate." },
          { label: "You hide it well", answer: "I hide everything well! I am very loud! It works!" },
        ],
      },
      { say: "I bought this bakery with money I did not have. If the oven dies, the bread dies, and then what is this street? A street. Just a street.", replies: [{ label: "It won't die" }] },
      { say: "You say that like a person who has not seen her mood. But thank you. Take another roll. You have paid." },
    ],
  },
  {
    opens: "Shh. Shh! Listen. No, that was me. Listen to the dough.",
    ask: "It makes a sound?",
    beats: [
      {
        say: "When it is ready, yes! A little sigh. My grandmother could hear it from the next room. Six of us in two rooms, and she fed the whole stair.",
        replies: [
          { label: "The whole stair?", answer: "Four floors! From an oven the size of a hat box!" },
          { label: "Can you hear it?", answer: "Some days. On the good days. Just now, almost." },
        ],
      },
      { say: "Nobody on that stair had anything. But nobody went hungry. I did not know we were poor until I was fifteen. That is what bread can do.", replies: [{ label: "That's why you bake" }] },
      { say: "That is why I get up at four. The baking I would happily do at noon, like a civilised person." },
    ],
  },
  {
    opens: "My friend. I did a bad thing. I fell asleep. On the dough. IN the dough.",
    ask: "Are you all right?",
    beats: [
      {
        say: "I woke up with a loaf on my face! Olive found me. She did not laugh. That was worse.",
        replies: [
          { label: "You need a rest", answer: "I need eleven rests. I have time for none." },
          { label: "How long this time?", answer: "Nineteen hours awake. I counted them on the ceiling." },
        ],
      },
      { say: "I cannot stop. If I stop once, forty breakfasts do not happen. So I do not stop. And so I fall in the dough. You see my problem.", replies: [{ label: "Let someone help you" }] },
      { say: "Help. Hm. I am better at giving it than taking it. Like every baker. Like every grandmother. ...I will think about it. Loudly." },
    ],
  },
  {
    opens: "Ask me what time I woke up. Ask me! ASK ME!",
    ask: "What time, Mateo?",
    beats: [
      {
        say: "SIX! The sun was up! I thought I had died! They took the first bake without me. I handed over my grandmother's rolling pin, and I slept.",
        replies: [
          { label: "How was the bread?", answer: "Perfect. I was furious for a whole minute. Then I ate four." },
          { label: "You gave up the pin?", answer: "To use! Not to keep! ...Maybe to keep. One day." },
        ],
      },
      { say: "I thought the bakery was me. It is not me. It is the bread. And the bread does not care whose hands, if the hands care.", replies: [{ label: "You taught them well" }] },
      { say: "I did! I am magnificent! And rested! I have never seen this street at noon with my eyes open. It is beautiful. Come. I will buy YOU a roll." },
    ],
  },
];
