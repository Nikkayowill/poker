import { below, delivered, evening, has, heard, morning, stage, type Persona } from "../types";

export const RAY: Persona = {
  asks: { general: "How's the farm, Ray?", story: "Tell me about Preston" },
  hello: {
    first: ["Mm. There you are.", "Good. You found the place."],
    regular: ["Mm. Chores done?", "Good to see you.", { say: "Early. Good. Sun's not high yet.", when: morning }, "You look like you've been working. Good."],
    again: ["Mm. Back already.", "Forget something?"],
    away: ["Been a few days. Farm noticed.", "Mm. Thought you'd got lost."],
  },
  general: [
    { say: "I bring them in of an evening with the call. Six o'clock, by the hens. You're welcome to join in. The hens aren't fussed about talent.", when: heard("ray", 4) },
    "{born} was born on this ground. First in a long while. My father would have stood at the fence an hour.",
    "You named one {yours}. My father never named stock. I always did, behind his back.",
    { say: "Umar wrote down that the tenor was flat. Decent of him to admit it.", when: heard("uma", 4) },
    { say: "Jonah came up and did the feed with me. Good hands on that boy. Told him so.", when: heard("jonah", 4) },
    { say: "Heard you practising the call. Better. The hens only looked a little embarrassed.", when: heard("ray", 4) },
    { say: "Shelter's finished, I hear. Mm. That's the farm doing what it was for.", when: stage("shelter", 3) },
    { say: "Vince told me a thing he'd been carrying. Took him long enough. He's all right.", when: heard("vince", 3) },
    "Hay's in. Good week.",
    "Always one more job.",
    "Sunday I sing in the choir. Umar sings tenor. I'm the bass. Somebody has to be.",
    "Dev knows soil. We argue about it. Best part of my week.",
    "Vince and I talk engines. It's mostly nodding.",
    "The old place looks better than it has in years. Don't tell it I said so.",
    { say: "Walked past the shelter. Lights on, soup on. That's how a town ought to look.", when: stage("shelter", 1) },
  ],
  needs: [
    { say: "Is that stew? Hold it there. I'll take it off your hands.", when: has("stew", "meat_pie", "venison_stew", "fish_chowder") },
    { say: "Milk. Good. Beats anything out of a can.", when: has("milk", "eggs", "bread", "biscuits") },
    { say: "Town needs hot meals and wood and stone. Same as always. You've been good about it.", when: stage("shelter", 1) },
    { say: "Shelter's the thing. Hot meals on the Supply Board, then repairs. Start there.", when: below("shelter", 1) },
    "Keep the beds watered. The rest follows.",
  ],
  story: [
    "Grew up in Preston, Nova Scotia. Animals, a garden, a lot of weather.",
    "We sold what we raised. Honest living. Never rich. Never hungry.",
    { say: "Raised steers and hens as a boy. My father taught me one rule. Feed them before you feed yourself.", minTalks: 3 },
    { say: "I'm older now. Rely on you more than I let on.", minTalks: 5 },
    { say: "Funny thing. Seeing the farm feed neighbours again. It's what I wanted.", when: delivered(1), minTalks: 8 },
  ],
  gift: ["Hm. For me? Let's have a look.", "You didn't have to. Mm. Show me."],
  friend: {
    hello: ["Mm. There's a face I like seeing.", "Come sit. The work will keep a minute."],
    close: ["Kettle's on. I poured two.", { say: "Chores are done. This is when I get silly. You've been warned.", when: evening }],
    home: ["Mm. You're home. That's all I wanted to know."],
    story: ["My father would have liked you. He didn't like many.", "I do a rooster impression. The hens hate it. The choir has banned it.", "Sunday I sing bass beside Umar. The rest of the week I sing to the cows. They don't mind the wrong notes."],
  },
  thanks: {
    loved: ["Mm. Now that's what I like. Thank you.", "Reminds me of my mother's table. That's high praise."],
    liked: ["That's good. I'll have it with my tea."],
    neutral: ["Mm. Kind of you. A stew never goes wrong with me, for next time."],
    already: "You've done plenty for me today. Tomorrow's another day.",
  },
  recalls: {
    loved: "Had {gift} on my mind. That was decent of you.",
    first: "First thing you ever brought me was {gift}. Didn't say much at the time. Should have.",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter. Mm. That's the farm doing what it was for. Proud of you.",
  },
  gatherings: {
    planting: "First supper of the growing year. Eat light. There's work in the morning.",
    river: "River day. Hot. I'm in the shade and I'm staying in it.",
    harvest: "Mm. Whole town at one table. My father would have liked this. Sit.",
    longnight: "Last night of winter. We stay up and see it out. Always have.",
  },
  bye: ["Mm. Back to it.", "Good talk. Don't be late for supper.", "Right. See you tomorrow.", "Mind the weather."],
};
