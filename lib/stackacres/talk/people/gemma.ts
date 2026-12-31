import { sold } from "../sold";
import { below, has, heard, keeps, news, stage, type Persona } from "../types";

export const GEMMA: Persona = {
  asks: { needs: "What do you need?" },
  hello: {
    first: ["Hold still. Your sleeve's coming apart. I'm Gemma. I fix that sort of thing.", "A new face. And a new coat, soon, by the look of that one."],
    regular: ["There you are. Let me look at you.", "Hello, farmer. Nice boots. Terrible socks, I bet.", "Ah, a customer. Or a friend. Same price.", "Stand up straight. Good. Hello."],
    again: ["Back again? Your collar's still fraying.", "Twice in a day. You must like the company."],
    away: ["Where've you been? You look like you slept in a hedge.", "Gone a while. Your jacket missed me."],
  },
  general: [
    { say: "Ned and I have the same scissors. His have a bit of red wool on the handle.", when: (c) => c.talks >= 20 },
    { say: "I've got a drawer full of buttons off things the children grew out of.", when: (c) => c.talks >= 40 },
    { say: "I still put a pocket in the lining, even when they don't ask. Where else do you keep a letter?", when: (c) => c.talks >= 60 },
    { say: "There's an odd button on Ned's cuff, and he won't hear a word about it. So I haven't said one. It's been hard.", when: news("ned", 5, 0) },
    { say: "I bought your {sold} off Iris before anyone else got near. There's half a sleeve in it already.", when: sold("cloth") },
    { say: "I carry the coats over to the hall myself now. I like to see who puts their hands in the pockets.", when: heard("gemma", 4) },
    { say: "Sheep on your farm! That's wool I can vouch for. Bring me a fleece and I'll make it sing.", when: keeps("sheep") },
    { say: "Pablo runs my deliveries to the minute now. He calls the handcart 'the fleet'.", when: heard("pablo", 4) },
    { say: "Ada asked for more hangers. I gave her twelve and didn't say a word. I wanted to say several.", when: heard("ada", 3) },
    "Good wool beats fancy fabric every time.",
    "Pablo hauls the heavy bolts. Complains, but he hauls them.",
    "Ada let me fit her a coat. Big day.",
    "A good interview outfit is half the job.",
    "I can tell a lot about a person from their hems.",
    "Winter comes fast here. I sew like it's tomorrow.",
    { say: "There's a little girl who comes by to sort my buttons. She does them by colour.", minTalks: 2 },
    { say: "My little helper calls these buttons fish scales. See how the blue comes and goes?", minTalks: 4 },
    { say: "I saved a pearl button for the girl who sorts them. She held it up to my ear. Now I need a pair.", minTalks: 7 },
  ],
  needs: [
    { say: "Is that wool? Bring it here. That's a coat waiting to happen.", when: has("wool") },
    { say: "Cloth! Now we're talking.", when: has("cloth") },
    { say: "A cured pelt? That's the warmest collar in town.", when: has("cured_pelt") },
    { say: "Wool blankets go on the Supply Board for the shelter. Every one counts.", when: has("wool_blanket") },
    { say: "Fixing up the shelter takes cloth, then blankets. Plan ahead.", when: below("shelter", 2) },
    { say: "The shelter's done right now. Blankets on every bed. You did that.", when: stage("shelter", 3) },
    "Wool makes cloth. Cloth and wool blankets keep the shelter warm.",
    "Got sheep? Then you've got winter coats waiting to happen.",
  ],
  story: [
    "Every coat on the shelter rack has a hidden pocket. My little secret.",
    "Lost my factory job once. Picked up a needle. Never looked back.",
    { say: "I got Pierre an interview jacket last spring. He cried. Don't tell him I told you.", minTalks: 3 },
    { say: "You remind me why I do this. People trying. That's all I need.", minTalks: 6 },
  ],
  gift: ["For me? Let's see if it's well made.", "A gift. How lovely. Show me."],
  friend: {
    hello: ["There's my favourite pair of muddy boots.", "Come here. Loose thread. There. Now, hello."],
    close: ["Sit by me while I hem. I like the company, when it's yours."],
    home: ["There you are! Let me look at you. Yes. Still our farmer."],
    story: ["I keep a drawer of cloth for people I like. There's a piece in there with your name on it.", "The factory let me go with one sewing machine to my name. It's still the best thing I own.", "Every shelter coat gets a hidden pocket. Don't tell. That's the point of hidden."],
  },
  thanks: {
    loved: ["Feel that. That's quality. You've an eye, you know.", "Oh, this is lovely. Someone's going to be warm this winter."],
    liked: ["How kind. I'll have it with my tea, away from the good cloth."],
    neutral: ["That's thoughtful of you. If you ever have spare wool, I'd dance."],
    already: "You've spoiled me once today already. Tomorrow, if you must.",
  },
  recalls: {
    loved: "I told everyone at the inn about {gift}. Everyone. Twice.",
    first: "You turned up with {gift} that first time. I decided about you right there.",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter. I've a coat waiting for every new bed. You keep me busy, love.",
  },
  visit: {
    call: "Coo-ee! Gemma, at your gate, love. I've come to see where my wool starts.",
    hello: ["Look at all this! And you in those boots. I'll measure you for proper ones, don't argue.", { say: "Is that wool? Off your own sheep? Let me feel. Oh, that's lovely. That's a coat already.", when: has("wool") }, { say: "{sheep}, I hear! Oh, look at that wool, still on the hoof.", when: keeps("sheep") }],
  },
  gatherings: {
    planting: "Aprons on, sleeves up, the lot of them. Spring suits this town.",
    river: "Rolled-up trousers on every one of them. I'll be mending hems all week.",
    harvest: "Look at them, all in their good coats. Half of those are mine, you know.",
    longnight: "Every coat I made this year is out in the square. I've counted nineteen. Look at them.",
  },
  bye: ["Off you go. Shoulders back.", "Back to the machine.", "Bring me wool and we'll talk again.", "Stay warm, farmer."],
};
