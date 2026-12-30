import { heard, landlord, rainy, type Persona } from "../types";

export const WINNIE: Persona = {
  asks: { general: "How's the churchyard?", story: "Tell me about the stones" },
  hello: {
    first: ["Oh, hello. I'm Winnie. I look after the churchyard. You're welcome to sit.", "Hello, dear. Mind the lavender."],
    regular: ["Hello, dear. The bees say hello too.", "Oh, hello. It's a gentle day.", "Good to see you, dear. Come, walk a bit.", { say: "Rain on the stones. Everything's so green.", when: rainy }],
    again: ["Back again, dear? Lovely.", "Twice today. The yard likes visitors."],
    away: ["You've been away, dear. The lavender's grown.", "There you are. I was thinking of you."],
  },
  general: [
    "I said a word for {lost}, up on the high meadow. I hope you don't mind. I do it for everyone.",
    { say: "You own my cottage now. They're kind hands to be in. I told the bees.", when: landlord },
    { say: "Umar talks to his Miriam while he weeds. I talk to mine. We don't interrupt each other.", when: heard("uma", 2) },
    "It's always quiet in the churchyard. That's why I like it.",
    "The bees have found the lavender.",
    "Someone has to tend the old stones.",
    "Umar and I share the beds. He grows beans, I grow flowers.",
    "Elsie sits here sometimes. She doesn't speak. It's lovely.",
    "I like how every stone has a name, and a name has a story.",
  ],
  needs: [
    "The churchyard beds could use compost. Anything from the farm is welcome.",
    "Flowers for the shelter table cost nothing. I'll grow them if you bring seed.",
    "I look after the old stones. You look after the living. Good work, both.",
    "If you hear someone's feeling low, send them here. Tea and quiet.",
  ],
  story: [
    "I came here after my husband died. The yard gave me something to do.",
    "Every spring I clean the old names. Some are almost gone.",
    { say: "I talk to the stones. They don't mind my chatter.", minTalks: 3 },
    { say: "You have a kind way of listening. I don't meet it often.", minTalks: 6 },
  ],
  gatherings: {
    planting: "The bees are waking. I told them about the supper. They're pleased.",
    river: "The dragonflies are out. I've counted nine. One sat on my hat.",
    harvest: "I brought lavender for the tables. The bees came too. They weren't asked.",
    longnight: "I say a name for everyone who isn't here. It takes a while. I don't mind.",
  },
  bye: ["Go gently, dear.", "Come by the lavender again.", "Bye now. Mind the bees.", "Thank you for stopping."],
};
