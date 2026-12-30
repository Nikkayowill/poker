import { all, has, heard, not, owns, rainy, stage, type Persona } from "../types";

export const ELSIE: Persona = {
  asks: { general: "How are you, Elsie?", story: "What do you like?" },
  hello: {
    first: ["Oh. Hello. I'm Elsie. You can stand there. That's fine.", "Hi. You're new. I noticed your boots. They're very muddy."],
    regular: ["Oh. Hi.", "Hello.", "Oh! You startled me. Hi.", "Hi. I was counting the bricks on the bakery. There are a lot.", { say: "Hi. I like the sound of rain on the awnings.", when: rainy }],
    again: ["Hello again. That's two times today.", "Oh. You came back. Okay. Hi."],
    away: ["You weren't here for a few days. I noticed.", "Hi. It's been four days. Or more. I wasn't counting. I was a little."],
  },
  general: [
    { say: "Mateo fell asleep in the dough. I didn't laugh. I wanted to. It was a very good shape.", when: heard("maya", 3) },
    { say: "Dev told you about the fog. Good. Now there are two of us who know how to sit.", when: heard("dev", 2) },
    "I named the bakery cat Biscuit. She's orange, so it fits.",
    "Biscuit sat on my lap for eleven minutes today.",
    "Loud places are hard. Here is not loud. I like here.",
    "Mateo said my scones were perfect. I think he meant it.",
    "Dev likes it when I just sit with him. I like it too.",
    "I'm watching a show about a girl who runs a bakery on the moon. It's very good.",
    "I like games where you farm. You do it for real. That's interesting.",
    { say: "The Market put the flour at the right height. I can reach all of it now.", when: stage("grocery", 1) },
    { say: "The gym is loud. But I can hear people laughing, so it's a good loud.", when: stage("gym", 1) },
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
    { say: "The diploma's still in the drawer. I looked at it, though.", when: all(heard("elsie", 1), not(heard("elsie", 4))) },
    { say: "I want to bake at the bakery someday. When I'm ready. Maybe soon.", when: not(heard("elsie", 3)), minTalks: 4 },
    { say: "The bakery at four in the morning is the best room in town. It hums.", when: heard("elsie", 3) },
    { say: "People ask if I'm Elsie. I say yes. It's on the card.", when: heard("elsie", 4) },
    { say: "The ovens are yours now. So I suppose I work for you. That's fine. You're easy.", when: all(heard("elsie", 4), owns("bakery")) },
    { say: "You're easy to talk to. That isn't true of most people.", minTalks: 7 },
  ],
  gift: ["For me? Oh. Okay. I'll look carefully.", "A present? I didn't expect that. Thank you. Let me see."],
  friend: {
    hello: ["Oh, good. It's you. You're on my list of easy people.", "Hi. Biscuit moved over so you can sit."],
    close: ["Hi. I was hoping it would be you, and it is."],
    home: ["You came back. I kept a list of things to tell you. There are nine."],
    story: ["I practise conversations sometimes. I don't have to practise ours.", "Some days Dev thinks I'm someone he used to know. He calls me honey. I don't correct him. I sit with him until he's back.", "I had a credit card once. It got bigger than me. I pay a little back every month. I have a chart.", "Beara and Pierre are my friends. She explains bridges. He explains salt. I explain yeast. It works."],
  },
  thanks: {
    loved: ["This is one of my favourite things. You remembered exactly.", "Oh. Oh, this is very good. I'm going to eat it slowly."],
    liked: ["Thank you. I can bake with this. That makes it a good present."],
    neutral: ["Thank you. I don't know what to do with it yet. I always know what to do with bread."],
    already: "You gave me one today already. One is the right number. Tomorrow is a new number.",
  },
  recalls: {
    loved: "I wrote about {gift} in my notebook. It got a whole page.",
    first: "The first thing you gave me was {gift}. I remember firsts.",
  },
  visit: {
    call: "Hello. It's Elsie. I'm at your gate. It was eleven hundred steps from the road. About.",
    hello: ["It's quiet here. A good quiet. I counted two birds and one of you.", { say: "You have flour. Made here? I'd like to see where. Not now. I've used up my new things for the day.", when: has("flour") }],
  },
  bye: ["Okay. I'm going to the bakery now.", "Bye. That was nice. Actually nice.", "I need a quiet minute. Bye.", "See you. I'll tell Biscuit you said hi."],
};
