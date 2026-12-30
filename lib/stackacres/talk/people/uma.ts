import { below, collecting, has, heard, news, rainy, stage, type Persona } from "../types";

/** Umar (stored as `uma`): church caretaker. */
export const UMA: Persona = {
  asks: { general: "How's the churchyard?", story: "Tell me a story" },
  book: true,
  hello: {
    first: ["Ah, hello. You must be the farmer. I'm Umar. Lean in, I talk softly.", "Welcome. Sit a moment. The bench is warm."],
    regular: ["Ah, hello. Tea?", "Good to see you. Sit, the bench is warm.", "Hello, farmer. Lean in, I talk softly.", { say: "Ah. Rain on old stone. My favourite sound.", when: rainy }],
    again: ["Ah, back again. Good. Sit.", "Twice in a day. The well approves."],
    away: ["Ah, you've been away. I kept your bench warm.", "A few days! The beds noticed. And so did I."],
  },
  general: [
    { say: "'Somebody's dear one.' I have read a good many stones. That is the best of them.", when: news("winnie", 4, 0) },
    { say: "Winnie left that stone plain. I have talked for an hour on a Sunday and said less.", when: news("winnie", 4, 1) },
    { say: "I take the notebook to a bench in the afternoon. History walks past, and sometimes it sits down.", when: heard("uma", 4) },
    { say: "Luis's lemon tree has flowered. He told me in a whisper, the way one reports a miracle.", when: heard("luis", 4) },
    { say: "Ray has been practising his bass part. He says the cows are an honest audience.", when: heard("ray", 2) },
    { say: "The shelter is finished. I have read a great deal of history. Very little of it ends this well.", when: stage("shelter", 3) },
    "This well was dug before the church. Most people don't know that.",
    "I keep pressed leaves in my notebook. A whole year of autumns.",
    "Luis grows the peppers. I grow patience.",
    "Spinach from the churchyard bed. Best in town.",
    "Elsie and Dev sat with me all morning. Good company.",
    "Fresh bread and quiet. That is enough.",
    { say: "You can hear laughing from the chapel in the evenings now. Old walls like that.", when: stage("shelter", 2) },
  ],
  needs: [
    { say: "Spinach, lettuce, radish? Those would feed a whole church supper.", when: has("spinach", "lettuce", "radish") },
    { say: "Bread? Warm tea, warm bread. A fine pair.", when: has("bread") },
    { say: "The shelter lives in the chapel now. Meals and blankets keep it going.", when: below("shelter", 1) },
    { say: "A few more meals off the Supply Board and the shelter can start its repairs. Not so far off.", when: collecting("shelter") },
    { say: "The roof is mended. The shelter is warm. I am grateful.", when: stage("shelter", 1) },
    "Wood and stone mend old walls. I have seen it done.",
  ],
  story: [
    "I taught history once. Now I mostly live in it.",
    "Ray sings bass, I sing tenor. Between us, half a choir.",
    "The bridge was wood once. They rebuilt it in stone in a single summer.",
    { say: "Everyone has a story. Most just need asking.", minTalks: 3 },
    { say: "I keep a notebook of everyone's birthday. Yours is in there now.", minTalks: 5 },
    { say: "I opened the church basement for meals. A good kitchen makes a good church.", minTalks: 8 },
  ],
  gift: ["For me? How kind. Let me see.", "A gift. Thank you. I'll look."],
  friend: {
    hello: ["Ah, my friend. The bench has been waiting for you.", "Good, it is you. I have a story I was saving."],
    close: ["Sit. We do not even need to talk. That is the best kind of friend."],
    home: ["You are home. I kept the lamp by the gate lit a little longer."],
    story: ["I taught hundreds of students. A few became friends. It is good to find another so late.", "My wife kept a garden like this one. I talk to her while I weed. She would have liked you.", "I know how everyone in town takes their tea. It is in the notebook, next to the birthdays."],
  },
  thanks: {
    loved: ["How lovely. This is just what my little kitchen was missing.", "Ah. You chose this with care. I can tell. Thank you."],
    liked: ["Thank you. A simple kindness is still a kindness."],
    neutral: ["How thoughtful. I will find a place for it. Fresh bread is also always welcome."],
    already: "You have been kind to me already today. Let me enjoy that one first.",
  },
  recalls: {
    loved: "I was grateful for {gift} all over again this morning.",
    first: "The first thing you brought me was {gift}. I've told that story to a few people since.",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter. I have written the date in my notebook, and your name beside it.",
  },
  visit: {
    call: "Good day. It is Umar, at your gate. I thought the walk would do me good, and it has.",
    hello: ["A farm that feeds a town. I have read about such places. It is better to stand in one.", { say: "Radishes from this ground? My wife swore by them. You have made an old man's day.", when: has("radish") }],
  },
  gatherings: {
    planting: "They have held this supper longer than the church has stood. I looked it up.",
    river: "This river carried the first families here. Now it carries toy boats. A fair retirement.",
    harvest: "A town at one table. I shall press a leaf for it. Sit by me. There is tea.",
    longnight: "We sit up with the old year so that it does not leave alone. It is the oldest custom we have.",
  },
  bye: ["Go gently.", "Off you go. Mind the steps.", "Come back for tea.", "I'll write this one in my book. A good chat."],
};
