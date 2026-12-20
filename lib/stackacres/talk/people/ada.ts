import { below, delivered, has, rainy, stage, type Persona } from "../types";

/** Ada: blunt, guarded, hates pity. Softens slowly for people who show up and treat her as an equal. */
export const ADA: Persona = {
  asks: { general: "You alright?", story: "What's your deal?" },
  hello: {
    first: ["Who are you? Oh. The farmer. Great.", "If you're from the hall, I already filled in the form."],
    regular: ["What.", "You again. Fine.", "Oh. Hey.", "Make it quick.", { say: "Ugh, rain. Hey.", when: rainy }],
    again: ["Back already? Don't you have crops or something?", "Twice in one day. People will talk."],
    away: ["Thought you'd quit on this town. Everyone does.", "Oh. You're alive. Cool."],
  },
  general: [
    "I'm fine. Really. Stop looking at me like that.",
    "Hall's got the good radiator. I got here first.",
    "Gemma made me try on a coat. It's actually warm. Don't tell her.",
    "Rhea's alright. For a cop.",
    "Kito says I've got a good jab. Whatever.",
    "Mateo slips me day-old bread. Still good.",
    "Everyone here talks too much. Except Umar.",
    "I don't do lectures. I do biscuits.",
  ],
  needs: [
    { say: "Is that stew? Don't wave it around if it's not for me.", when: has("stew", "pot_pie") },
    { say: "That a wool blanket? The shelter's short. Just saying.", when: has("wool_blanket") },
    { say: "The shelter needs hot meals. Stew, pot pie, fish fry. Put them on the Supply Board.", when: below("shelter", 1) },
    { say: "Enough meals came in. Now the chapel roof needs fixing. Wood, stone, Gold. Your move.", when: delivered("shelter", 8) },
    { say: "Roof doesn't leak anymore. So. Thanks. I guess.", when: stage("shelter", 1) },
    "I don't need anything. The shelter does. Hot food. Blankets.",
  ],
  story: [
    "Not much to tell. I'm seventeen. I look after myself.",
    "Been on my own since I was a kid. I'm good at it.",
    { say: "People see the shelter and think they know me. They don't.", minTalks: 2 },
    { say: "You keep coming back. Most people don't. I noticed.", minTalks: 4 },
    { say: "Kito wants me at the gym when it opens. Might go. Might not.", minTalks: 6 },
    { say: "Honestly? This town's the first place I've wanted to stay.", minTalks: 9 },
  ],
  gift: ["For me? If this is charity I'm walking away. Okay, let me see.", "You didn't have to. Fine. Show me."],
  bye: ["Okay. Bye.", "I'm done talking now.", "See you. Or not. Whatever.", "Thanks. For stopping."],
};
