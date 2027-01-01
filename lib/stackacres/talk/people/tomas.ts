import { advised, landlord, late, matterAt, morning, not, rainy, type Persona } from "../types";

export const TOMAS: Persona = {
  asks: { general: "Quiet up your way?", story: "What do you do all day?" },
  hello: {
    first: ["Hm. New farmer. Tomas. I'm the one with the clothesline.", "Oh. Hello. You've found me. Nobody finds me."],
    regular: ["Hm. Hello.", "Oh. It's you. Fine.", "Not much going on. As planned.", { say: "Rain. The washing's wet again. Wonderful.", when: rainy }],
    again: ["Back? Quiet up here. Stay a minute.", "Twice in a day. I'll have to tidy."],
    away: ["Hm. You've been away. Thought maybe you'd moved.", "Oh. You. It's been days. Nice surprise."],
  },
  general: [
    { say: "Lost a sock off the line. Found it halfway up a pear tree.", when: (c) => c.talks >= 20 },
    { say: "Gemma showed me how to hang a shirt so the pegs don't leave marks.", when: (c) => c.talks >= 40 },
    { say: "I know who's home by the washing. Doesn't mean I go knocking.", when: (c) => c.talks >= 60 },
    { say: "You own my house now. Nothing's changed. That's the highest praise I give.", when: landlord },
    "The clothesline's full again. There's always more laundry.",
    "Nothing happens up my end. Suits me.",
    "I like a quiet road. A bird, a cart, that's plenty.",
    "Sam makes decent soup. I tell him so every week. He doesn't believe me.",
    { say: "Hugo and I don't talk. We nod. It's a good friendship.", when: not(matterAt(1)) },
    "People rush. I've never understood it.",
    { say: "One cart so far. Milk, I think.", when: morning },
    { say: "Sheets are hanging across the kitchen. Have to duck to get at the kettle.", when: rainy },
    { say: "Heard an owl a while back. That's about it.", when: late },
    { say: "Hugo asked about my washing. Told him it was mostly socks.", when: advised(0), minTalks: 10 },
    { say: "Saw Hugo. Two nods each. Then I went in for tea.", when: advised(1), minTalks: 12 },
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
    { say: "I mend shirts. Sit by the window where I can see to thread the needle.", minTalks: 10 },
    { say: "I used to leave the radio on here. Took a while to get used to sleeping without the traffic.", minTalks: 16 },
  ],
  matter: {
    before: [
      "Hugo didn't nod at me yesterday. I expect it's nothing.",
      "Hugo's not nodded three days running. I've been going over it. I may have nodded too soon last time. That might be it.",
    ],
    asks: "I could go and ask Hugo what's wrong. Or nod as usual, and wait. You know people. Which?",
    advice: [
      {
        label: "Go and ask him",
        answer: "Hm. With words. All right. I'll practise on the washing.",
        after: [
          "I asked him. His glasses broke. He couldn't see me. He thought I'd stopped nodding at him.",
          "Sat on Hugo's bench an hour. He talked. So did I, a bit. We've agreed not to make a habit of it.",
        ],
        since: "Hugo and I talk now. Four words, sometimes five. It hasn't spoiled anything.",
      },
      {
        label: "Nod and wait",
        answer: "Good. I was hoping you'd say that.",
        after: [
          "I nodded. He squinted. Then he nodded back so hard his hat came off. New glasses, he says.",
          "He'd broken the old ones, all that time. 'Thought it was you,' he said. 'Wasn't sure.' Longest talk we've had.",
        ],
        since: "Hugo nods twice now. Once for hello, once to say he can see me. Good system.",
      },
    ],
  },
  known: {
    hello: ["Oh. Good. It's you, and not somebody.", "Hm. I heard your boots. Put the pot on.", "You again. I've got used to that. Didn't expect to."],
    home: "Oh. There you are. It's been quiet. Too quiet, even. I didn't know there was such a thing.",
  },
  gatherings: {
    planting: "Everyone's cheerful. It's the light. I'm cheerful too. Don't spread it about.",
    river: "Whole town's by the river. Means my road is empty. I came anyway. Odd.",
    harvest: "A lot of people. I'll stay an hour. ...It's been two. Don't mention it.",
    longnight: "Dark, cold and quiet. My kind of night. And they've all turned up to it.",
  },
  bye: ["Right. Back to my washing.", "Mind the road.", "Hm. Good talk. Short.", "Bye, then. Don't be a stranger."],
};
