import { has, heard, news, stage, type Persona } from "../types";

export const YUSUF: Persona = {
  asks: { general: "How's the grill?", needs: "Need anything?" },
  hello: {
    first: ["Hello, friend. I'm Yusuf. I patch people up and cook fish. Eaten today?", "Ah, a new face. Come, sit by the grill."],
    regular: ["Hello, friend. All in one piece?", "You look a little pale. Water first.", "Ah, good. Come, sit by the grill.", "Hey. How's the heart? The real one."],
    again: ["Back again. Good. Drink some water.", "Twice in a day. Everything alright?"],
    away: ["A few days away. Hope nothing's bruised.", "There you are. I was starting to wonder."],
  },
  general: [
    { say: "I went to Priya's supper for one plate. I stayed to do the washing up. It was that sort of night.", when: news("priya", 4) },
    { say: "Late in the day I walk the quay, then the benches. Everybody is accounted for. Then I can eat.", when: heard("yusuf", 4) },
    { say: "Pierre cooked for the shelter. Twelve plates. He says it was nothing. I saw his hands.", when: heard("pierre", 4) },
    { say: "I keep my kit at the station now. A real shelf for it, with a door that shuts.", when: stage("safety", 2) },
    "First aid is mostly just paying attention.",
    "Pierre and I argue about spice. He's wrong.",
    "Jonah brings the catfish. I bring the heat.",
    "Nobody gets a lecture from me. Just a bandage.",
    "Bell peppers are sweet, hot peppers are brave. You need both.",
    "A hot meal is medicine too.",
  ],
  needs: [
    { say: "Peppers! Bell peppers! Yes. Hand them over, the grill's hungry.", when: has("pepper", "bell_pepper") },
    { say: "Fish? Trout, catfish, anything. I'll make it sing.", when: has("trout", "catfish", "bluegill") },
    "Hot meals for the shelter. Fish chowder especially.",
    "Fill the board's meal orders. People heal on full stomachs.",
    "Venison stew counts for the shelter too. Very good for the body.",
    "Eaten today? Good. Eat again.",
  ],
  story: [
    "Big cities missed too much. Here I know everyone's name.",
    { say: "Rhea and Vince keep the station running. I keep them fed.", when: stage("safety", 1) },
    { say: "I chose a small town on purpose. Fewer people fall through the cracks.", minTalks: 3 },
    { say: "I keep a first-aid kit at the shelter. Nobody there waits for a bandage.", minTalks: 6 },
  ],
  gift: ["For me? How kind. Let me look.", "A gift. Thank you, friend. Show me."],
  friend: {
    hello: ["My friend. You look well. I checked.", "Ah, good. I kept the warm seat by the grill for you."],
    close: ["You don't need to be hurt to visit. But you know that by now."],
    home: ["You're home, and in one piece. Sit. Eat. Then talk."],
    story: ["In the city I knew a thousand names and nobody's supper. I know yours, more or less.", "Pierre wants my pepper fish recipe. I want his sauce. Neither of us will blink first."],
  },
  thanks: {
    loved: ["Ah, wonderful! This goes on the grill right now.", "This is perfect. You have a good heart. I mean medically, too."],
    liked: ["Very kind. Good for the body, this."],
    neutral: ["Thank you, friend. Kindness counts as medicine. So do peppers."],
    already: "One gift a day is a healthy dose. Come back tomorrow.",
  },
  recalls: {
    loved: "I told my mother about {gift}. Now she asks after you.",
    first: "You gave me {gift} the first time. I went home in a better mood than I left.",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter. A warm room prevents more than I can cure. Thank you, my friend.",
    safety: "You paid for {round} at the station. My kit has a home now. So, I think, do I.",
  },
  visit: {
    call: "My friend! It is Yusuf, at your gate. No one is hurt. I only came to visit.",
    hello: ["Good air out here. I would prescribe it, if I could carry it back.", { say: "Peppers! Grown here? My friend, we must talk about a fish I have in mind.", when: has("pepper", "bell_pepper") }],
  },
  gatherings: {
    planting: "Fresh greens after a long winter. This is medicine. Take two helpings.",
    river: "Pepper fish for the whole town. And hats. Please, everyone, hats.",
    harvest: "Everybody eats. That is the rule, and at this table the whole town keeps it.",
    longnight: "Hot soup for everyone, and gloves for those who forgot. I brought spares.",
  },
  bye: ["Stay hydrated. I mean it.", "Off you go. Mind your fingers with that hoe.", "Grill's hot. Gotta go.", "Take care of yourself, friend."],
};
