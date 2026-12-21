import { has, type Persona } from "../types";

/** Tilly: lives by the mill and the river. Bright, cheerful, covered in flour dust, loves the sound of the wheel. */
export const TILLY: Persona = {
  asks: { general: "How's the mill?", needs: "Need grain?" },
  hello: {
    first: ["Oh, hi! I'm Tilly! I work at the mill. Excuse the flour.", "Hello! You brought wheat, I hope. Joking. Hi!"],
    regular: ["Oh, hi! Flour dust gets into everything.", "Hello! The wheel's turning nicely.", "Hi! Come see the mill, it's so loud and lovely.", "Hey! Careful, I'm covered in flour."],
    again: ["Oh, again! I'm still floury.", "Hi again! The wheel's going strong."],
    away: ["Where were you?! The wheel missed you.", "Oh, hi! Long time, no flour."],
  },
  general: [
    "I like the sound of the mill. It's like the town's heartbeat.",
    "Flour dust gets into everything. My hair. My tea. My dreams.",
    "Gus runs the quay. I say hi to every barge.",
    "Olive and Mateo are my best customers. Sorry, my best friends.",
    "The river never stops. Neither does the wheel. I find that comforting.",
    "I sneeze once an hour. Flour. Always flour.",
  ],
  needs: [
    { say: "Wheat! Yes! Bring it in, I'll grind it right now.", when: has("wheat") },
    { say: "Flour already? You're ahead of me.", when: has("flour") },
    "The mill turns wheat into flour. The bakers turn flour into bread. It all starts with you.",
    "More wheat means more flour means more bread for the shelter. That's the whole chain.",
  ],
  story: [
    "I grew up by this river. The mill was my playground.",
    "I wanted to be a baker. I ended up the miller. Close enough.",
    { say: "When it's quiet, I like to sit by the wheel and just listen.", minTalks: 3 },
    { say: "You grow it, I grind it, they bake it. I like being a link.", minTalks: 6 },
  ],
  gift: ["For me? A gift?! Oh, I'll open it right now!", "Oh! A present! Let me see!"],
  bye: ["Bye! Mind the wheel!", "Come back when you've got wheat!", "Bye bye! Wash the flour off!", "See you at the mill!"],
};
