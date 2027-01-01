import { landlord, matterAt, not, stage, type Persona } from "../types";

export const FELIX: Persona = {
  asks: { general: "Where to today?", story: "Why so fast?" },
  hello: {
    first: ["Hi! I'm Felix! Race you to the bridge! Wait, you're new. Okay, we'll race later.", "Oh! A new person! Hi! Can't stop long, I'm late for everything!"],
    regular: ["Hi! Quick, I've got errands!", "Oh! It's you! Race you to the bridge!", "Hey! Walk fast, talk faster!", "Hi hi hi! Guess what?"],
    again: ["Oh! Again! I've run the square four times!", "Hi! I'm already tired. Don't tell anyone."],
    away: ["You're back! I missed three races!", "Where were you?! I need a rival!"],
  },
  general: [
    { say: "I can get to the bridge in forty seconds. Thirty if you start counting late.", when: (c) => c.talks >= 20 },
    { say: "Rhea timed me with her watch. Can we go back to counting out loud?", when: (c) => c.talks >= 40 },
    { say: "I walked all the way home with Hugo. He knows where all the good skipping stones are.", when: (c) => c.talks >= 60 },
    { say: "You own my house! I'm never in it! Good luck finding me for the rent! Kidding, it's under the mat!", when: landlord },
    "I've walked this square four times already. Today.",
    "I never could sit still. My legs just go.",
    "Ned says I'd wear out my boots by Friday. He's probably right.",
    { say: "Kito says I'd be a good runner. I'm thinking about it.", when: not(matterAt(1)) },
    "I run Ned's mending to people. And Olive's loaves. And anything, really.",
    "The bridge is exactly forty-two steps. I counted. Twice.",
    { say: "The gym has a treadmill! You run and you don't go anywhere! I love it! I hate it!", when: stage("gym", 2) },
    { say: "Olive lets me take the bread if I keep it upright. Even round corners!", minTalks: 2 },
    { say: "Olive saw me tuck a loaf under my chin to get the door open. She made me keep that one.", minTalks: 4 },
    { say: "Olive holds the door for me now. I can get up a fair speed before I even hit the street!", minTalks: 7 },
  ],
  needs: [
    "I can carry things! Orders for the Supply Board? I'll run them over.",
    "If anyone needs something fetched, send me. Free. Mostly.",
    "I'd love a pair of sturdy boots. Gemma might know where.",
    "Bring me something to deliver, farmer! Anything! I'm bored!",
  ],
  story: [
    "I'm quick but I'm clumsy. Both are true.",
    "I want to be the fastest in town. Then the fastest anywhere.",
    { say: "I get restless when it's quiet. Running makes my head calm.", minTalks: 3 },
    { say: "You never tell me to slow down. That's why I like you.", minTalks: 6 },
  ],
  matter: {
    before: [
      "Kito said he'll race me! Properly! To the bridge and back! I said yes! Then I had to lie down!",
      "I ran it nine times and only fell over four! Is that good?! It's better than yesterday!",
    ],
    asks: "The race is tomorrow! Do I go fast right from the start, or save some for the end?! You're calm! Calm people know!",
    advice: [
      {
        label: "Fast from the start",
        answer: "FAST! Yes! That was my whole plan anyway!",
        after: [
          "I led ALL the way to the bridge! Then Kito went past me, whistling! I've never been so happy!",
          "Kito says it's the best start he's ever seen! He's teaching me the rest of it! There's a REST of it!",
        ],
        since: "Kito and I run every morning now! I still win the first half! Nobody beats me to the first half!",
      },
      {
        label: "Save some for the end",
        answer: "Save some. SAVE some. I've never saved anything in my life!",
        after: [
          "I was last at the bridge! And then I wasn't! He only beat me by an arm! An ARM!",
          "Kito wants to race again! HE asked ME! He said please!",
        ],
        since: "I won one! ONE! Kito shook my hand! I'm never washing it! Ned says I have to!",
      },
    ],
  },
  known: {
    hello: ["It's YOU! I ran here! I run everywhere, but this time it was for you!", "Hi hi hi! I told everyone you'd be by! I was right!", "You! Walk with me! I'll go slow! Slow-ish!"],
    home: "You're back you're back you're BACK! I ran to your gate every day! It's really good exercise!",
  },
  gatherings: {
    planting: "I ran the seed packets to every table! Twice! Somebody has to!",
    river: "I've raced everyone to the bridge! I won most! Kito doesn't count!",
    harvest: "I carried nine dishes here! Running! Dropped none! Well. One. It was soup.",
    longnight: "I ran a lap of the square to keep warm! Six laps! I'm very warm!",
  },
  bye: ["Bye! Race you later!", "Gotta go gotta go gotta go!", "See you! I'll be faster next time!", "Bye bye bye!"],
};
