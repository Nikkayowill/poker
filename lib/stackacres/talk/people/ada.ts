import { below, collecting, has, heard, rainy, repairable, stage, type Persona } from "../types";

export const ADA: Persona = {
  asks: { general: "You alright?", story: "What's your deal?" },
  hello: {
    first: ["Who are you? Oh. The farmer. Great.", "If you're from the hall, I already filled in the form."],
    regular: ["What.", "You again. Fine.", "Oh. Hey.", "Make it quick.", { say: "Ugh, rain. Hey.", when: rainy }],
    again: ["Back already? Don't you have crops or something?", "Twice in one day. People will talk."],
    away: ["Thought you'd quit on this town. Everyone does.", "Oh. You're alive. Cool."],
  },
  general: [
    { say: "Gemma's coats have a secret pocket. I'm not telling you where. That's the whole point.", when: heard("gemma", 2) },
    { say: "Rhea leaves bread on the bridge wall for some kid. She thinks nobody's noticed. Everybody's noticed.", when: heard("rhea", 3) },
    { say: "Kito showed me his nieces' and nephews' drawings. One's a goat. He thinks it's him.", when: heard("kiko", 2) },
    { say: "The shelter's done. All of it. It doesn't feel like a place you end up any more. Whatever. It's nice.", when: stage("shelter", 3) },
    { say: "Kito put me on the treadmill. I hate it. I went back twice.", when: stage("gym", 2) },
    "I'm fine. Really. Stop looking at me like that.",
    "Hall's got the good radiator. I got here first.",
    "Gemma made me try on a coat. It's actually warm. Don't tell her.",
    "Rhea's alright. For a cop.",
    "Kito says I've got a good jab. Whatever.",
    "Mateo slips me day-old bread. Still good.",
    "Everyone here talks too much. Except Umar.",
    "I don't do lectures. I do biscuits.",
    { say: "The gym smells like feet. I go every day.", when: stage("gym", 1) },
  ],
  needs: [
    { say: "Is that stew? Don't wave it around if it's not for me.", when: has("stew", "pot_pie") },
    { say: "That a wool blanket? The shelter's short. Just saying.", when: has("wool_blanket") },
    { say: "The shelter needs hot meals. Stew, pot pie, fish fry. Put them on the Supply Board.", when: collecting("shelter") },
    { say: "Enough meals came in. Now the chapel roof needs fixing. Wood, stone, Gold. Your move.", when: repairable("shelter") },
    { say: "Roof doesn't leak anymore. So. Thanks. I guess.", when: stage("shelter", 1) },
    "I don't need anything. The shelter does. Hot food. Blankets.",
  ],
  story: [
    "Not much to tell. I'm seventeen. I look after myself.",
    "Been on my own since I was a kid. I'm good at it.",
    { say: "People see the shelter and think they know me. They don't.", minTalks: 2 },
    { say: "You keep coming back. Most people don't. I noticed.", minTalks: 4 },
    { say: "Kito wants me at the gym when it opens. Might go. Might not.", when: below("gym", 1), minTalks: 6 },
    { say: "Honestly? This town's the first place I've wanted to stay.", minTalks: 9 },
  ],
  gift: ["For me? If this is charity I'm walking away. Okay, let me see.", "You didn't have to. Fine. Show me."],
  friend: {
    hello: ["Oh, it's you. Good. I mean, whatever.", "Saved you half a biscuit. Don't make it weird."],
    close: ["There you are. I was about to be bored."],
    home: ["You came back. People say they will. You did."],
    story: ["I put your name on my form. Emergency contact. It's just a form.", "I lost someone last year. I'm still mad at him. I still miss him. Both. Don't say anything.", "Rhea listens, and she doesn't write it down. First badge that ever did that."],
  },
  thanks: {
    loved: ["This is actually my favourite. How'd you know? Never mind. Thanks.", "Okay. That's really good. There's something in my eye. Shut up."],
    liked: ["That's decent. Thanks. I mean it."],
    neutral: ["Uh. Sure. Thanks. I'm more of a biscuits person."],
    already: "You already gave me something today. I'm not a charity. Come back tomorrow.",
  },
  recalls: {
    loved: "I kept thinking about {gift}. Don't make it weird.",
    first: "First thing you ever gave me was {gift}. I thought you wanted something. You didn't.",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter. I'm not going to make a thing of it. But I know it was you.",
    gym: "Kito told me who paid for {round} at the gym. He would not shut up about it. So. Thanks.",
  },
  visit: {
    call: "Hey. It's Ada. Your gate was open. I'm not snooping. I'm looking.",
    hello: ["So this is it. It's bigger than I thought. Quieter, too. I get why you like it.", { say: "You've got eggs on you. From here? Okay. That's actually cool.", when: has("eggs") }],
  },
  bye: ["Okay. Bye.", "I'm done talking now.", "See you. Or not. Whatever.", "Thanks. For stopping."],
};
