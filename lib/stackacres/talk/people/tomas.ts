import { landlord, rainy, type Persona } from "../types";

export const TOMAS: Persona = {
  asks: { general: "Quiet up your way?", story: "What do you do all day?" },
  hello: {
    first: ["Hm. New farmer. Tomas. I'm the one with the clothesline.", "Oh. Hello. You've found me. Nobody finds me."],
    regular: ["Hm. Hello.", "Oh. It's you. Fine.", "Not much going on. As planned.", { say: "Rain. The washing's wet again. Wonderful.", when: rainy }],
    again: ["Back? Quiet up here. Stay a minute.", "Twice in a day. I'll have to tidy."],
    away: ["Hm. You've been away. Thought maybe you'd moved.", "Oh. You. It's been days. Nice surprise."],
  },
  general: [
    { say: "You own my house now. Nothing's changed. That's the highest praise I give.", when: landlord },
    "The clothesline's full again. There's always more laundry.",
    "Nothing happens up my end. Suits me.",
    "I like a quiet road. A bird, a cart, that's plenty.",
    "Sam makes decent soup. I tell him so every week. He doesn't believe me.",
    "Hugo and I don't talk. We nod. It's a good friendship.",
    "People rush. I've never understood it.",
  ],
  needs: [
    "I don't need much. A pot of tea and a dry day.",
    "If you're looking to do good, the shelter needs hot food. I just do my washing.",
    "The Supply Board has more use for your vegetables than my kitchen does.",
    "Fresh bread now and then wouldn't hurt. That's all I'll say.",
  ],
  story: [
    "I used to live in the city. Too loud. I picked a road with no neighbours.",
    "Most days, I hang washing and watch the weather. It's enough.",
    { say: "Quiet isn't lonely, if you pick it yourself.", minTalks: 3 },
    { say: "I like you. You don't fill every silence.", minTalks: 6 },
  ],
  supper: "A lot of people. I'll stay an hour. ...It's been two. Don't mention it.",
  bye: ["Right. Back to my washing.", "Mind the road.", "Hm. Good talk. Short.", "Bye, then. Don't be a stranger."],
};
