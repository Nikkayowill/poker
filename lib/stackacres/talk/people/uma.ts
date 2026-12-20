import { below, has, rainy, stage, type Persona } from "../types";

/** Umar (stored as `uma`): church caretaker. Measured, poetic, dryly funny, warm tea for anyone weighed down. */
export const UMA: Persona = {
  asks: { general: "How's the churchyard?", story: "Tell me a story" },
  hello: {
    first: ["Ah, hello. You must be the farmer. I'm Umar. Lean in, I talk softly.", "Welcome. Sit a moment. The bench is warm."],
    regular: ["Ah, hello. Tea?", "Good to see you. Sit, the bench is warm.", "Hello, farmer. Lean in, I talk softly.", { say: "Ah. Rain on old stone. My favourite sound.", when: rainy }],
    again: ["Ah, back again. Good. Sit.", "Twice in a day. The well approves."],
    away: ["Ah, you've been away. I kept your bench warm.", "A few days! The beds noticed. And so did I."],
  },
  general: [
    "This well was dug before the church. Most people don't know that.",
    "I keep pressed leaves in my notebook. A whole year of autumns.",
    "Luis grows the peppers. I grow patience.",
    "Spinach from the churchyard bed. Best in town.",
    "Elsie and Dev sat with me all morning. Good company.",
    "Fresh bread and quiet. That is enough.",
  ],
  needs: [
    { say: "Spinach, lettuce, radish? Those would feed a whole church supper.", when: has("spinach", "lettuce", "radish") },
    { say: "Bread? Warm tea, warm bread. A fine pair.", when: has("bread") },
    { say: "The shelter lives in the chapel now. Meals and blankets keep it going.", when: below("shelter", 1) },
    { say: "Eight deliveries and the shelter can start its repairs. Not so far off.", when: below("shelter", 1) },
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
  bye: ["Go gently.", "Off you go. Mind the steps.", "Come back for tea.", "I'll write this one in my book. A good chat."],
};
