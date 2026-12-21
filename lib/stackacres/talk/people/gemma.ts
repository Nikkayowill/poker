import { below, has, stage, type Persona } from "../types";

/** Gemma: tailor. Brisk, sharp-eyed, warm, dry encouraging humor. Treats everyone like a VIP. */
export const GEMMA: Persona = {
  asks: { needs: "What do you need?" },
  hello: {
    first: ["Hold still. Your sleeve's coming apart. I'm Gemma. I fix that sort of thing.", "A new face. And a new coat, soon, by the look of that one."],
    regular: ["There you are. Let me look at you.", "Hello, farmer. Nice boots. Terrible socks, I bet.", "Ah, a customer. Or a friend. Same price.", "Stand up straight. Good. Hello."],
    again: ["Back again? Your collar's still fraying.", "Twice in a day. You must like the company."],
    away: ["Where've you been? You look like you slept in a hedge.", "Gone a while. Your jacket missed me."],
  },
  general: [
    "Good wool beats fancy fabric every time.",
    "Pablo hauls the heavy bolts. Complains, but he hauls them.",
    "Ada let me fit her a coat. Big day.",
    "A good interview outfit is half the job.",
    "I can tell a lot about a person from their hems.",
    "Winter comes fast here. I sew like it's tomorrow.",
  ],
  needs: [
    { say: "Is that wool? Bring it here. That's a coat waiting to happen.", when: has("wool") },
    { say: "Cloth! Now we're talking.", when: has("cloth") },
    { say: "A cured pelt? That's the warmest collar in town.", when: has("cured_pelt") },
    { say: "Wool blankets go on the Supply Board for the shelter. Every one counts.", when: has("wool_blanket") },
    { say: "Fixing up the shelter takes cloth, then blankets. Plan ahead.", when: below("shelter", 3) },
    { say: "The shelter's done right now. Blankets on every bed. You did that.", when: stage("shelter", 3) },
    "Wool makes cloth. Cloth and wool blankets keep the shelter warm.",
    "Got sheep? Then you've got winter coats waiting to happen.",
  ],
  story: [
    "Every coat on the shelter rack has a hidden pocket. My little secret.",
    "Lost my factory job once. Picked up a needle. Never looked back.",
    { say: "I got Pierre an interview jacket last spring. He cried. Don't tell him I told you.", minTalks: 3 },
    { say: "You remind me why I do this. People trying. That's all I need.", minTalks: 6 },
  ],
  gift: ["For me? Let's see if it's well made.", "A gift. How lovely. Show me."],
  bye: ["Off you go. Shoulders back.", "Back to the machine.", "Bring me wool and we'll talk again.", "Stay warm, farmer."],
};
