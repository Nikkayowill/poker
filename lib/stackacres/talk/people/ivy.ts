import { all, collecting, has, heard, repairable, stage, type Persona } from "../types";

/** Beara (stored as `ivy`): civil engineering student, farmhand and friend. */
export const IVY: Persona = {
  asks: { general: "What are you working on?", needs: "Can I help?" },
  hello: {
    first: ["Hey, you! I'm Beara. I'm studying civil engineering. Need a hand with anything?", "Oh, hi! You're the farmer? I have so many ideas for your drainage."],
    regular: ["Hey, you! Need a hand with anything?", "Oh, hi! I've been thinking about your irrigation.", "Hey! Good timing. I just solved something.", "Hi! How's the farm? And, importantly, the soil?"],
    again: ["Hi again! I thought of something while you were gone.", "Oh, hey! I was just about to find you."],
    away: ["You're back! I've drawn three diagrams since you left.", "Hi! I nearly redesigned your whole irrigation while you were gone. Nearly."],
  },
  general: [
    { say: "I drew your gate in the margin of my notes. Got the hinge on backwards.", when: (c) => c.talks >= 20 },
    { say: "Dev spotted a mistake in my drawing from halfway across the table. He had his glasses on for once.", when: (c) => c.talks >= 40 },
    { say: "I called the farm home the other day. On the phone to Mum. She went very quiet for a second.", when: (c) => c.talks >= 60 },
    { say: "I walk down to the allotments every morning to look at my drain. It's just a ditch. It's the best ditch in the valley.", when: heard("ivy", 4) },
    { say: "I said no to the city. My professor sighed for a full minute. I timed it.", when: heard("ivy", 4) },
    "I fixed the coop hinge. You're welcome!",
    "Got a puzzle for me? Or a biscuit? Either works.",
    "I'm mapping the town's drains. For fun.",
    "This square needs better benches. I've drawn them already.",
    "Elsie and Pierre are my favourite people to talk to. Different reasons, both great.",
    "Everything's a puzzle if you ask the right question.",
    { say: "I check the shelter roof every time it rains. It holds. I still check.", when: stage("shelter", 1) },
    { say: "The station's wiring diagram is beautiful now. Vince let me label it.", when: stage("safety", 1) },
    { say: "I'm measuring the puddle by the bridge. One boot across at the narrow end.", minTalks: 2 },
    { say: "Elsie lent me some chalk. I traced the edge of that bridge puddle to see where it dries first.", minTalks: 4 },
    { say: "I've got six drawings of the same puddle. Come look, you can see exactly where the path dips!", minTalks: 7 },
  ],
  needs: [
    { say: "Biscuits? Cake? Okay, you know me too well.", when: has("biscuits", "cake") },
    { say: "Is that salad? I could eat that all day. Hand it over!", when: has("salad", "lettuce", "spinach") },
    { say: "The shelter's repairs are my favourite project. I've drawn the roof three times.", when: collecting("shelter") },
    { say: "Deliveries are in. The shelter just needs Gold, wood and stone, and I can start on the roof.", when: repairable("shelter") },
    { say: "The shelter roof is done and it's perfect. The load calculations are chef's kiss.", when: stage("shelter", 1) },
    { say: "The Market's next. The shelving layout is a fun puzzle. Keep those deliveries coming.", when: all(stage("shelter", 1), collecting("grocery")) },
    "Good buildings start with wood and stone. And a drawing. Mostly a drawing.",
  ],
  story: [
    "I'm a civil engineering student. I like structures, water, and weird drawings.",
    { say: "I helped design the new shelter supports. It's the best thing I've done.", when: stage("shelter", 1) },
    { say: "I volunteer here because it matters. A good building feeds a whole street.", minTalks: 3 },
    { say: "I turned down a summer job to stay. I'd do it again.", minTalks: 6 },
  ],
  gift: ["For me? You're the best! Let me see!", "A gift! Okay, I'm too excited. Show me!"],
  friend: {
    hello: ["It's you! I saved the good pencil for this.", "Hey, friend! I named a bracket after you. It's a very strong bracket."],
    close: ["My favourite person! Sit, I need your opinion on a truss."],
    home: ["You're home! I have so much to show you. Sit down first."],
    story: ["I used to work late on my own. It's better with someone to show things to.", "Ray keeps trying to pay me. I keep saying no. I'm here because I want to be.", "Brainteaser for you. Three goats, one bridge, one lantern. No, wait. I have to draw it."],
  },
  thanks: {
    loved: ["You remembered! This is getting eaten before I finish my sketch.", "Oh, this is perfect. Structurally and also in every other way."],
    liked: ["Ooh, thank you! That's lunch solved."],
    neutral: ["Oh, thank you! I'll find a use for it. Though if you ever have biscuits, I won't say no."],
    already: "You already gave me something today! Save it for tomorrow. I'll still be here, drawing.",
  },
  recalls: {
    loved: "I did the maths on {gift}. It checks out. It was great.",
    first: "Remember {gift}? Your very first gift! I drew it. It's in the margin of a bridge.",
  },
  gatherings: {
    planting: "Everyone brought seeds to swap! I made a chart of who has what. It's already wrong. I love it.",
    river: "They race little boats! I built one. It has a keel. It's very fast, in theory.",
    harvest: "Look at everyone! I worked out the seating. Nobody followed it. It's perfect anyway.",
    longnight: "I worked out how much longer tomorrow's daylight is. Two minutes! It counts!",
  },
  bye: ["Okay, back to my diagrams!", "See you soon! Think about drainage.", "Bye! Go be brilliant.", "Catch you later!"],
};
