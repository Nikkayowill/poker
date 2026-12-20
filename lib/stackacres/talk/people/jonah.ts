import { has, morning, type Persona } from "../types";

/** Jonah: big country personality, takes a beat to say it, loyal and coachable. Fishes the quay every day. */
export const JONAH: Persona = {
  asks: { general: "Catching anything?", needs: "Need a hand?" },
  hello: {
    first: ["Well hey there, partner! Name's Jonah. I fish. That's... that's about it!", "Howdy! You the new farmer? Ain't you a sight!"],
    regular: ["Hey! Uh... hey! Good to see ya.", "Partner! Pull up a dock plank.", "Well hey there!", { say: "Mornin'! Fish are up early, and so am I!", when: morning }],
    again: ["Back again! Ya miss me that bad?", "Well lookit that. Twice in a day!"],
    away: ["Where ya been, partner? River's been lonesome.", "There ya are! I was fixin' to send a search party. A real small one."],
  },
  general: [
    "River don't care who you are. That's why I like it.",
    "Caught one so big it near caught me back.",
    "Yusuf's pepper fish made me cry. Good cryin'.",
    "Folks think I'm slow. I just like gettin' it right.",
    "Ray says I'm a fast learner. Slow talker, fast learner.",
    "Bruno swings by the quay. We don't say much. Best kind of company.",
  ],
  needs: [
    { say: "Is that corn? Sweet corn's the best bait there is. Don't tell the fish.", when: has("corn") },
    { say: "Now THAT is a fine lookin' fish fry!", when: has("fish_fry") },
    "Fish fry and chowder go to the shelter off the Supply Board!",
    "Catch 'em, cook 'em, send 'em to the shelter. Easy as pie.",
    "Catfish stew counts too. Folks at the shelter love it.",
    "Bluegill, trout, catfish. I know where every one of 'em hides.",
  ],
  story: [
    "Grew up on my daddy's farm. I can still drive a tractor in my sleep.",
    "Trout's like a mule. Gotta be patient or it won't budge.",
    { say: "Wasn't easy after we lost the farm. But the river took me in.", minTalks: 3 },
    { say: "You take time to show me stuff. Most don't. That means a lot.", minTalks: 5 },
    { say: "Someday I wanna help Ray with the animals. I'd be real good at it.", minTalks: 8 },
  ],
  gift: ["For me?! Well I'll be! Lemme see!", "Aw, shucks. You shouldn't have! ...Lemme look."],
  bye: ["Well, fish ain't gonna catch themselves!", "See ya 'round, partner!", "Gotta git. River's callin'.", "You come fishin' sometime, hear?"],
};
