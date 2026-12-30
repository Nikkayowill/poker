import { sold } from "../sold";
import { below, has, landlord, morning, rainy, stage, type Persona } from "../types";

/** Iris keeps the General Store. */
export const IRIS: Persona = {
  asks: { general: "Busy today?", needs: "What sells?" },
  hello: {
    first: ["Oh, hello! Iris. I keep the General Store. If I don't have it, I'll know who does."],
    regular: ["Oh good, it's you! Talk to me while I dust.", "Hello! You've caught me between customers.", "Hi there! What's the news from the farm?", { say: "Good morning! I've already rearranged a whole shelf.", when: morning }, { say: "Come in out of the wet! Well. Stand nearer, at least.", when: rainy }],
    again: ["You again! Did you forget something, or did I?", "Twice today! I'm going to start a tab for conversation."],
    away: ["There you are! I kept looking up every time the bell rang.", "You've been away! Quick, tell me everything."],
  },
  general: [
    { say: "Your {sold} went up on the shelf and came straight back down. I'd call that a good sign.", when: sold("garden", "larder", "cooked", "fish") },
    { say: "You bought my building! I tidied before you could look. I tidy anyway, but still.", when: landlord },
    "I can tell what someone's cooking from three things in their basket.",
    "I alphabetised the jars. Then I found out nobody else thinks in alphabetical.",
    "Priya came in for salt and left two hours later. Best customer I have.",
    "The bell over my door is older than I am. It sticks when it's cold.",
    "Hugo buys one candle a week. I've never asked. I'd like to.",
    { say: "I thought I'd mind the Market being smart again. Turns out busy streets are good for everyone.", when: stage("grocery", 1) },
  ],
  needs: [
    { say: "Eggs! They never last till noon. Everybody wants them.", when: has("eggs") },
    { say: "Is that wool? Gemma will be in the second she hears.", when: has("wool") },
    { say: "The Market needs a hand more than I do. I manage. Quinn's running on string.", when: below("grocery", 1) },
    "Things people cook with. Always. Nobody stops eating.",
    "Bring a bit of everything. Shops go stale when every shelf's the same.",
  ],
  story: [
    "I came to mind the store for one summer. That was eleven summers ago.",
    "I read the backs of tins when it's quiet. You'd be surprised how many are poetry.",
    { say: "I used to think I'd leave. Then I realised I knew what everyone takes in their tea.", minTalks: 3 },
    { say: "I put things aside when I think you'd like them. Just to show you. Is that odd?", minTalks: 6 },
  ],
  gatherings: {
    planting: "I've a new seed rack in for the season. I'm only mentioning it. Twice.",
    river: "I sold every sun hat in the shop. Every one! I'm wearing the last.",
    harvest: "Oh, isn't it lovely? I know who brought every dish. Ask me. Go on.",
    longnight: "I sold the last pair of mittens at noon. To myself. It's bitter out.",
  },
  bye: ["Bell's going! Bye!", "Come and tell me more later!", "Off you go. I've a shelf calling my name.", "Bye! Mind the step."],
};
