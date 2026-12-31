import { sold } from "../sold";
import { advised, evening, has, landlord, late, morning, rainy, type Persona } from "../types";

export const NED: Persona = {
  asks: { general: "How's the mending?", needs: "Need thread?" },
  hello: {
    first: ["Hm. New farmer. Ned. I mend things. That sleeve could use me.", "Ah. A customer or a loiterer. Which?"],
    regular: [
      "Hello. Hold still. That button's loose.", "Hm. Your hem's uneven.", "Ah. You. Good. I need an opinion on this stitch.",
      { say: "Hm. Thought that was you. Can't tell navy from black in this light.", when: late },
    ],
    again: [
      "Back? Let me see that cuff again.", "Twice today. You're keeping me honest.",
      { say: "Hm. Back again. You'll have to show me that cuff in daylight.", when: late },
    ],
    away: ["Hm. You've been away. Your coat misses me.", "Ah. A familiar face. And a worn-out collar."],
  },
  general: [
    { say: "Gemma tied red wool on my good scissors. I thought she'd nicked them for a week.", when: (c) => c.talks >= 20 },
    { say: "I can mend a pocket without turning the trousers inside out. Takes twice as long.", when: (c) => c.talks >= 40 },
    { say: "I keep the old thimble on the windowsill. Doesn't fit any of my fingers now.", when: (c) => c.talks >= 60 },
    { say: "Iris has something of yours in from the flock. {sold}, she said. Lovely to the touch. A person could hem that with their eyes shut.", when: sold("cloth") },
    { say: "You own my house. I mended the curtains before you could see them. Professional pride.", when: landlord },
    "A good hem is an art. Nobody notices. That's the point.",
    "My needle's got a mind of its own.",
    "Coats don't mend themselves. Believe me, I've tried waiting.",
    "Gemma has the style. I have the patience. We make a team.",
    "Felix tears a seam every week. I've stopped being surprised.",
    "Good thread is half the work. The other half is the other half.",
    { say: "Three pairs of trousers before breakfast. All needed letting out.", when: morning },
    { say: "Mostly wet cuffs today. I've got them pinned up to dry.", when: rainy },
    { say: "Done for today. My thumb's got a little dent where the thimble sits.", when: evening },
    { say: "Caught myself reaching for the scissors to cut this odd button off. Habit.", when: advised(0) },
    { say: "Ada brought me the little lad's measurements. He's grown an inch already.", when: advised(1) },
  ],
  needs: [
    { say: "Cloth? Wool? Hand it over. I can mend or make with it.", when: has("cloth", "wool") },
    { say: "A cured pelt makes a fine collar. If you've got one, tell Gemma.", when: has("cured_pelt") },
    "Wool, cloth, a bit of leather. That's all I ask of the world.",
    "The shelter's racks need coats before winter. Send wool to Gemma and I'll do the finishing.",
  ],
  story: [
    "I learned the trade from my uncle. He was stricter than any teacher.",
    "Mending is a quiet kind of work. Nobody thanks you. That's fine.",
    { say: "Every stitch I take is somebody's good day tomorrow.", minTalks: 3 },
    { say: "You wear your clothes like you mean it. I respect that.", minTalks: 6 },
  ],
  matter: {
    before: [
      "Somebody left a child's coat on my step. No note. One sleeve gone. Hm. Nice wool, though.",
      "Patched the little coat. Found its button in the lining, saved in a twist of paper. Somebody meant to fix this.",
    ],
    asks: "Nobody's claimed the little coat. I could hang it in the window till they do. Or send it to the shelter, where it'd be worn. Well?",
    advice: [
      {
        label: "Hang it in the window",
        answer: "Hm. Where it can be seen. Fair.",
        after: [
          "A fellow stood at my window ten minutes. Didn't come in. Same again today.",
          "He came in. It was his boy's, and the boy's grown. He only wanted to see it whole. I gave him the coat. He gave me the button.",
        ],
        since: "There's an odd button on my own cuff now. Doesn't match. Don't you dare offer to fix it.",
      },
      {
        label: "Send it to the shelter",
        answer: "Aye. A coat's no use on a hook.",
        after: [
          "Ada says the coat went the day it got there. Small lad. Wouldn't take it off for supper.",
          "The lad came by to show me. He'd lost the button already. I'd kept a spare. You learn.",
        ],
        since: "Little coats keep turning up on my step. No notes. I mend them, Ada finds them somebody. Good arrangement.",
      },
    ],
  },
  known: {
    hello: ["Ah. You. That collar's holding. I looked before I said hello.", "Hm. Come in. I know your step. The left boot wants a heel.", "Good. Somebody with sense. Hold this pin."],
    home: "Hm. There you are. I'd put a button by for you. In case you came back short of one.",
  },
  gatherings: {
    planting: "I mended every apron in town for the planting. Not one thank you. One, now.",
    river: "Sun's good for drying. Every line in town is full. Lovely sight.",
    harvest: "Good cloth on the tables. I hemmed it. Nobody's noticed. You have, now.",
    longnight: "I mended mittens all week for this. Every thumb in town is my work.",
  },
  bye: ["Hm. Back to the needle.", "Mind that sleeve.", "Good day. Tell me if anything tears.", "Right. See you around."],
};
