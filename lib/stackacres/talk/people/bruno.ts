import { collecting, has, heard, morning, news, repairable, stage, type Persona } from "../types";

export const BRUNO: Persona = {
  asks: { general: "How's the slow life?" },
  hello: {
    first: ["Oh, hey. You're the new farmer? Cool. I'm Bruno. I mostly walk around.", "Hey! New face. That's rare. In a good way."],
    regular: ["Hey. No rush, right?", "Oh, hey. Walking anywhere? I'll walk.", "Farmer! Good timing. I was doing nothing.", { say: "Morning. Best part of the day, honestly.", when: morning }],
    again: ["Hey, round two. I'm not complaining.", "You keep finding me. I'm easy to find."],
    away: ["There you are. Thought you'd moved to the city.", "Hey stranger. Missed having someone to talk to."],
  },
  general: [
    { say: "There's a poem in Iris's window. About the river. I read it twice. That's between us.", when: news("gus", 4, 0) },
    { say: "I do Quinn's sheets at noon, then I walk down to the docks. It's the first schedule I've ever liked.", when: heard("bruno", 4) },
    { say: "Pierre and I talk, some days. We both know how fast a good thing burns down.", when: heard("pierre", 2) },
    { say: "The Market's busier since the second fix-up. I go a bit sooner now. Still slow. Just sooner.", when: stage("grocery", 2) },
    "Turns out I don't need much. Bread, a walk, a bench.",
    "I work from the bench sometimes. Best office I've had.",
    "Mateo's biscuits ruin every other biscuit.",
    "Fish chowder at the quay. That's a day done right.",
    "Ever just watch the river? Underrated.",
    "Pierre gets it. Too much pressure fries you.",
    "Pablo beat me at cards again. I'm getting closer. Maybe.",
    "Small life. Good naps.",
  ],
  needs: [
    { say: "Is that fish fry? Okay, now I'm hungry.", when: has("fish_fry", "fish_chowder") },
    { say: "The Market runs on the Supply Board. Fresh stuff from farms like yours keeps it open.", when: collecting("grocery") },
    { say: "Quinn's got the deliveries she needs. The Market just needs fixing up now.", when: repairable("grocery") },
    { say: "The Market looks great since the fix-up. I go every day now. Twice, sometimes.", when: stage("grocery", 1) },
    "Me? I'm good. But the board always wants fresh food. Tomatoes, broccoli, the works.",
  ],
  story: [
    "I grew up with a big house and a pool. Never felt this relaxed there.",
    "Old friends only called when they wanted something. You just say hi. I like that.",
    { say: "Offices made me feel boxed in. Here I can breathe.", minTalks: 2 },
    { say: "My family still thinks I'm wasting my life. I think I found it.", minTalks: 5 },
    { say: "You're a real friend, you know that? Didn't have many before.", minTalks: 8 },
  ],
  gift: ["For me? You're making my whole week.", "No way. Okay, let's see."],
  friend: {
    hello: ["Hey, you. I was hoping you'd walk by.", "There's my friend. Bench has room."],
    close: ["Best part of my walk is running into you."],
    home: ["Hey. You're back. The bench wasn't the same."],
    story: ["I used to have a full calendar and nobody to talk to. Now it's the other way round.", "We had a pool, growing up. I had a lot of friends every summer. Funny how that works.", "Offices make the walls close in on me. Out here they don't. It took a doctor to tell me that's allowed."],
  },
  thanks: {
    loved: ["Oh, this is my favourite. You really pay attention.", "Okay, that's the whole day made. Split it with me?"],
    liked: ["Nice. I'll have this by the river."],
    neutral: ["Hey, thanks. That's thoughtful. Bread's the way to my heart, though."],
    already: "You already got me something today. I'm still enjoying it. Tomorrow, maybe.",
  },
  recalls: {
    loved: "Still thinking about {gift}. That was a good day.",
    first: "You know what you gave me first? {gift}. I remember, because I sat down for it.",
  },
  repairs: {
    grocery: "You paid for {round} on the Market, I hear. It's my favourite stop on the loop. Thanks for that.",
  },
  visit: {
    call: "Hey! It's Bruno, at your gate. I added the farm to my loop. Just this once.",
    hello: ["Nice walk out. Nobody timing it. Your place smells like dirt and bread. That's a compliment.", { say: "Is that bread? Made out here? Okay, I'm adding the farm to the loop for good.", when: has("bread") }],
  },
  gatherings: {
    planting: "Planting supper. You eat, you get a seed, nobody rushes you. Civilised.",
    river: "Nowhere to be and a river to look at. Best day on the calendar.",
    harvest: "No schedule, a long table, good bread. This is my whole philosophy on a plate.",
    longnight: "Cold hands, warm cup, nobody in a hurry. I'd keep winter for nights like this.",
  },
  bye: ["Alright, I'm off to the docks.", "Catch you later. No hurry.", "Good chat. Seriously.", "Bakery's calling. Later."],
};
