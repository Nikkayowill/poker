import { type Persona } from "../types";

/** Felix: never sits still. Bright, quick, races everyone to the bridge, a runner of errands. */
export const FELIX: Persona = {
  asks: { general: "Where to today?", story: "Why so fast?" },
  hello: {
    first: ["Hi! I'm Felix! Race you to the bridge! Wait, you're new. Okay, we'll race later.", "Oh! A new person! Hi! Can't stop long, I'm late for everything!"],
    regular: ["Hi! Quick, I've got errands!", "Oh! It's you! Race you to the bridge!", "Hey! Walk fast, talk faster!", "Hi hi hi! Guess what?"],
    again: ["Oh! Again! I've run the square four times!", "Hi! I'm already tired. Don't tell anyone."],
    away: ["You're back! I missed three races!", "Where were you?! I need a rival!"],
  },
  general: [
    "I've walked this square four times already. Today.",
    "I never could sit still. My legs just go.",
    "Ned says I'd wear out my boots by Friday. He's probably right.",
    "Kito says I'd be a good runner. I'm thinking about it.",
    "I run Ned's mending to people. And Olive's loaves. And anything, really.",
    "The bridge is exactly forty-two steps. I counted. Twice.",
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
  gift: ["For me?! What is it?! Show me!", "A present! Hurry, I can't wait!"],
  bye: ["Bye! Race you later!", "Gotta go gotta go gotta go!", "See you! I'll be faster next time!", "Bye bye bye!"],
};
