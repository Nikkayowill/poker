import { below, evening, has, hasDog, heard, landlord, stage, type Persona } from "../types";

export const RHEA: Persona = {
  asks: { general: "How's your beat?", story: "Why this job?" },
  hello: {
    first: ["Hey. I'm Rhea. I walk the beat. If you ever need anything, find me.", "You must be the farmer. Welcome. Everything alright out here?"],
    regular: ["Hey. Everything alright?", "Farmer. Good to see you out.", "Hi there. Just walking my beat.", "You doing okay? Good.", { say: "Evening. Almost end of shift.", when: evening }],
    again: ["Back again. All good?", "Seems we keep crossing paths. Fine by me."],
    away: ["Haven't seen you in a few days. Doing okay?", "There you are. Been wondering."],
  },
  general: [
    { say: "I stop by the Market at lunch. The lad's facing every label the same way. I didn't say a word. I just bought beans.", when: heard("rhea", 4) },
    { say: "A guard dog out at the farm. Sensible. That's one less gate I worry about.", when: hasDog },
    { say: "You bought my place. I've known worse landlords. I arrested one. You'll do fine.", when: landlord },
    { say: "Ada told me she's staying. She said it like a threat. Best news I've had in a long while.", when: heard("ada", 4) },
    { say: "The station's better kitted since the second repair. Less time fixing my radio, more time walking.", when: stage("safety", 2) },
    { say: "The station's fully restored. People knock on the door now. They used to cross the road.", when: stage("safety", 3) },
    { say: "Vince whistles on his rounds now. Eleven years I've known him. Never heard that.", when: heard("vince", 4) },
    "Quiet docks are happy docks.",
    "Vince checks the wiring. I check the people.",
    "Most of this job is listening.",
    "Ada used to glare at me. Now she nods. Progress.",
    "I check the benches every round. Just in case.",
    "Rolls from the bakery at end of shift. The shelter gets them.",
    { say: "I walked my whole round last night and every bench was empty. Every one.", when: stage("shelter", 2) },
  ],
  needs: [
    { say: "Is that stew? Hot stew after a cold round. Nothing better.", when: has("stew") },
    { say: "Biscuits? Mateo's rolls are usually how I end my day. Those'd do too.", when: has("biscuits", "bread", "cake") },
    { say: "Shelter first. Safe beds make a safe town.", when: below("shelter", 2) },
    { say: "The station can open once the Market's repaired. I'm ready when it is.", when: below("grocery", 1) },
    { say: "The station's open. We can actually help people now. Thank you.", when: stage("safety", 1) },
    "Hot meals on the board feed the shelter. That keeps people off the benches.",
    "If you see someone struggling, come find me.",
  ],
  story: [
    "I grew up two streets over. Took the badge to look out for folks.",
    "Tickets don't help anyone sleep. Beds do.",
    { say: "People expect a cop to push them out. I'd rather connect them to a bed.", minTalks: 3 },
    { say: "You make my job easier. When people have food and warmth, trouble drops.", when: stage("shelter", 1), minTalks: 6 },
  ],
  gift: ["For me? You didn't have to. Let me see.", "Thanks. Let's see what you've got."],
  friend: {
    hello: ["Hey, you. My round just got better.", "There's my friend. Walk with me a bit?"],
    close: ["I always check your road last. That way I end the day smiling."],
    home: ["You're home safe. Good. That's the news I like."],
    story: ["People tell me their worries all day. You're one of the few who asks for mine.", "I grew up three streets from here. I took the badge so nobody gets moved along who has nowhere to go."],
  },
  thanks: {
    loved: ["Oh, that's exactly what this shift needed. Thank you.", "You're looking after me now? I could get used to it."],
    liked: ["That's kind. I'll have it on my break."],
    neutral: ["Thanks. I appreciate you thinking of me. Biscuits always work, by the way."],
    already: "You've been generous once today. Keep it. See me tomorrow.",
  },
  recalls: {
    loved: "Long shift last night. I thought about {gift}. It helped.",
    first: "You gave me {gift} when you hardly knew me. I notice that sort of thing.",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter. That's fewer people on my benches at night. Thank you.",
    safety: "You paid for {round} at the station. I've a desk that doesn't wobble now. I may frame the receipt.",
  },
  visit: {
    call: "Rhea, at your gate. Nothing's wrong. I'm off duty. I wanted to see the place.",
    hello: ["It's peaceful out here. I can see why you don't cause me any trouble.", { say: "Bread from your own flour? I'd have brought some from the bakery. I'll leave that with you.", when: has("bread") }],
  },
  gatherings: {
    planting: "Longer days from here. Easier rounds. I'm glad to see the back of winter.",
    river: "Everyone's by the water, so that's where I am. Nobody's gone under on my watch yet.",
    harvest: "Everyone's here, so my round is easy. One table. I've counted twice.",
    longnight: "Coldest night of the year, and nobody's alone in it. That's all I ever want from a shift.",
  },
  bye: ["Alright. Back on my rounds.", "Stay safe out there.", "Holler if you need me.", "Take care, farmer."],
};
