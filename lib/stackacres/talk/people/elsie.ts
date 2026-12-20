import { has, rainy, type Persona } from "../types";

/** Elsie: soft-spoken, literal, shy. Lights up about baking science, anime, cats and video games. */
export const ELSIE: Persona = {
  asks: { general: "How are you, Elsie?", story: "What do you like?" },
  hello: {
    first: ["Oh. Hello. I'm Elsie. You can stand there. That's fine.", "Hi. You're new. I noticed your boots. They're very muddy."],
    regular: ["Oh. Hi.", "Hello.", "Oh! You startled me. Hi.", "Hi. I was counting the bricks on the bakery. There are a lot.", { say: "Hi. I like the sound of rain on the awnings.", when: rainy }],
    again: ["Hello again. That's two times today.", "Oh. You came back. Okay. Hi."],
    away: ["You weren't here for a few days. I noticed.", "Hi. It's been four days. Or more. I wasn't counting. I was a little."],
  },
  general: [
    "I named the bakery cat Biscuit. She's orange, so it fits.",
    "Biscuit sat on my lap for eleven minutes today.",
    "Loud places are hard. Here is not loud. I like here.",
    "Mateo said my scones were perfect. I think he meant it.",
    "Dev likes it when I just sit with him. I like it too.",
    "I'm watching a show about a girl who runs a bakery on the moon. It's very good.",
    "I like games where you farm. You do it for real. That's interesting.",
  ],
  needs: [
    { say: "Are those eggs? Eggs at room temperature mix better. People skip that.", when: has("eggs") },
    { say: "Is that flour? Flour is the most important thing. Mostly.", when: has("flour") },
    { say: "Milk! Biscuits need milk. And cold butter.", when: has("milk") },
    "Mateo needs flour, eggs and milk. The bakery runs on them.",
    "Flour comes from wheat. Grow wheat, and the bakery is happy.",
    "The shelter likes warm food. Stew is good. Pot pie is better.",
  ],
  story: [
    "Bread rises because yeast makes gas. It's basically tiny balloons.",
    "Cold butter makes flaky layers. Warm butter makes flat biscuits.",
    { say: "I have a diploma in baking. I don't tell many people.", minTalks: 2 },
    { say: "I want to bake at the bakery someday. When I'm ready. Maybe soon.", minTalks: 4 },
    { say: "You're easy to talk to. That isn't true of most people.", minTalks: 7 },
  ],
  gift: ["For me? Oh. Okay. I'll look carefully.", "A present? I didn't expect that. Thank you. Let me see."],
  bye: ["Okay. I'm going to the bakery now.", "Bye. That was nice. Actually nice.", "I need a quiet minute. Bye.", "See you. I'll tell Biscuit you said hi."],
};
