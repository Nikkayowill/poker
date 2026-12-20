import { has, type Persona } from "../types";

/** Ned: tailor's mender. Dry, precise, proud of a good hem, talks about his needle like a stubborn friend. */
export const NED: Persona = {
  asks: { general: "How's the mending?", needs: "Need thread?" },
  hello: {
    first: ["Hm. New farmer. Ned. I mend things. That sleeve could use me.", "Ah. A customer or a loiterer. Which?"],
    regular: ["Hello. Hold still. That button's loose.", "Hm. Afternoon. Your hem's uneven.", "Ah. You. Good. I need an opinion on this stitch."],
    again: ["Back? Let me see that cuff again.", "Twice today. You're keeping me honest."],
    away: ["Hm. You've been away. Your coat misses me.", "Ah. A familiar face. And a worn-out collar."],
  },
  general: [
    "A good hem is an art. Nobody notices. That's the point.",
    "My needle's got a mind of its own.",
    "Coats don't mend themselves. Believe me, I've tried waiting.",
    "Gemma has the style. I have the patience. We make a team.",
    "Felix tears a seam every week. I've stopped being surprised.",
    "Good thread is half the work. The other half is the other half.",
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
  gift: ["For me? Hm. Unnecessary. Let me see.", "A gift. I'll examine the stitching."],
  bye: ["Hm. Back to the needle.", "Mind that sleeve.", "Good day. Tell me if anything tears.", "Right. See you around."],
};
