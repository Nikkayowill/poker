import { rainy, type Persona } from "../types";

/** Hugo: old, sat on the green before the bridge was stone. Gruff, remembers everything, sees plenty by sitting still. */
export const HUGO: Persona = {
  asks: { general: "What have you seen?", story: "How old is this town?" },
  hello: {
    first: ["Hm. New farmer. Hugo. I was on this green before the bridge was stone.", "Aye. Sit. You'll see more sitting than walking."],
    regular: ["Hm. You.", "Aye, hello. Sit a minute.", "Farmer. Mind the bench, it's got a wobble.", { say: "Rain. Good for my knees. Not.", when: rainy }],
    again: ["Aye, back. Sit.", "Twice in a day. You're keeping an old man company."],
    away: ["Been a while. The green was quiet.", "Aye, there you are. I wondered."],
  },
  general: [
    "Plenty to see if you sit still long enough.",
    "I used to know every face in this square. Fewer now. More, I suppose, too.",
    "Mabel and I trade the same three stories. We both know them by heart.",
    "Tomas nods at me. I nod back. Best friend I've got.",
    "The mill wheel never stops. Same as the river.",
    "Young Felix runs past every hour. I've timed him. He's slower on Mondays.",
  ],
  needs: [
    "I need nothing. The town needs hot food and warm beds. Think of them.",
    "If you want to help, fix what's broken. Roofs, walls, the old gym. Wood and stone.",
    "Folks forget the old ones. Check on them. It costs nothing.",
    "A quiet bench and a warm coat is enough for me. But the shelter needs more.",
  ],
  story: [
    "I watched them lay every stone in this square.",
    "I worked the mill when I was your age. My hands remember the grain.",
    { say: "I've seen this town thin out and come back. It does that.", minTalks: 3 },
    { say: "You remind me of the fellows who built the bridge. Stubborn. Good.", minTalks: 6 },
  ],
  gift: ["For me? Hm. Let's see.", "Aye. A present. Hand it here."],
  bye: ["Aye. Off you go.", "Mind the bridge. It's older than it looks.", "Hm. Good talking.", "Sit again sometime."],
};
