import { sold } from "../sold";
import { advised, below, landlord, not, rainy, stage, type Persona } from "../types";

export const HUGO: Persona = {
  asks: { general: "What have you seen?", story: "How old is this town?" },
  hello: {
    first: ["Hm. New farmer. Hugo. I was on this green before the bridge was stone.", "Aye. Sit. You'll see more sitting than walking."],
    regular: ["Hm. You.", "Aye, hello. Sit a minute.", { say: "Farmer. Mind the bench, it's got a wobble.", when: not(advised(0)) }, { say: "Rain. Good for my knees. Not.", when: rainy }],
    again: ["Aye, back. Sit.", "Twice in a day. You're keeping an old man company."],
    away: ["Been a while. The green was quiet.", "Aye, there you are. I wondered."],
  },
  general: [
    { say: "First time I sat on this bench the paint was wet.", when: (c) => c.talks >= 20 },
    { say: "Felix reckons I used to run. I let him think so.", when: (c) => c.talks >= 40 },
    { say: "There's a smooth spot on the arm of that bench. Just fits the heel of my hand now.", when: (c) => c.talks >= 60 },
    { say: "Ate your {sold}. Finished the lot. At my age that's applause.", when: sold("cooked") },
    { say: "Landlord, is it. I've outlived four. No offence meant. Some meant.", when: landlord },
    "Plenty to see if you sit still long enough.",
    "I used to know every face in this square. Fewer now. More, I suppose, too.",
    "Mabel and I trade the same three stories. We both know them by heart.",
    "Tomas nods at me. I nod back. Best friend I've got.",
    "The mill wheel never stops. Same as the river.",
    "Young Felix runs past every hour. I've timed him. He's slower on Mondays.",
    { say: "Heard the gym doors open again. Hadn't heard that sound in years.", when: stage("gym", 1) },
    { say: "Painted the mill door blue one summer. Got a good bit on my boots.", minTalks: 2 },
    { say: "Found a fleck of green under the blue on the mill door. Hm.", minTalks: 4 },
    { say: "Told Mabel she was right about the mill door being green once. Had to say it twice. She enjoyed it.", minTalks: 7 },
  ],
  needs: [
    "I need nothing. The town needs hot food and warm beds. Think of them.",
    { say: "If you want to help, fix what's broken. Roofs, walls, the old gym. Wood and stone.", when: below("gym", 1) },
    "Folks forget the old ones. Check on them. It costs nothing.",
    "A quiet bench and a warm coat is enough for me. But the shelter needs more.",
  ],
  story: [
    "I watched them lay every stone in this square.",
    "I worked the mill when I was your age. My hands remember the grain.",
    { say: "I've seen this town thin out and come back. It does that.", minTalks: 3 },
    { say: "You remind me of the fellows who built the bridge. Stubborn. Good.", minTalks: 6 },
  ],
  matter: {
    before: [
      "This bench has wobbled since I was courting. Been meaning to see to it. Fifty years, now.",
      "Vince had a look at the bench. Says it's one leg. Ten minutes' work. Ten minutes. Hm.",
    ],
    asks: "Vince'll mend the wobble tomorrow, if I say so. I don't know that I want it mended. What do you say?",
    advice: [
      {
        label: "Let him mend it",
        answer: "Aye. I suppose a bench ought to hold still.",
        after: [
          "It's mended. Sat there an hour. Too level. Kept thinking I was somewhere else.",
          "Vince found letters cut under the seat. Mine and hers. I'd forgotten. He asked did I want them sanded off. I said don't you dare.",
        ],
        since: "Bench doesn't wobble now. I still lean the way it used to. So does Mabel.",
      },
      {
        label: "Leave the wobble",
        answer: "Hm. Good. I'd have missed it.",
        after: [
          "Told Vince no. He asked why. I said she used to sit on the high side, so she'd slide down to me. He put his tools away.",
          "Vince comes and sits on the bench now. Low side. Says it's good for his back. It isn't.",
        ],
        since: "Mabel's learned to sit on the high side of the bench. She doesn't know why I smiled.",
      },
    ],
  },
  known: {
    hello: ["Aye. Your side of the bench is free. I've kept it so.", "Hm. I'd have been put out if that wasn't you.", "There's the farmer. Sit. I've been saving up a good one."],
    home: "Aye. You. I told Mabel you'd be back. She said she knew. We both looked at the road, mind.",
  },
  gatherings: {
    planting: "Sixty planting suppers. The seeds change. The arguments don't.",
    river: "I've a chair, a hat and the river. Ask me for nothing till it cools.",
    harvest: "Best seat's the one by the pie. I've held it since noon.",
    longnight: "Eighty winters seen out from this spot. This one wasn't the worst.",
  },
  bye: ["Aye. Off you go.", "Mind the bridge. It's older than it looks.", "Hm. Good talking.", "Sit again sometime."],
};
