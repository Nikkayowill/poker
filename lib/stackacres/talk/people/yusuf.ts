import { has, type Persona } from "../types";

/** Yusuf: volunteer paramedic and dockside cook. Gentle, reassuring, dryly witty, no lectures. */
export const YUSUF: Persona = {
  asks: { general: "How's the grill?", needs: "Need anything?" },
  hello: {
    first: ["Hello, friend. I'm Yusuf. I patch people up and cook fish. Eaten today?", "Ah, a new face. Come, sit by the grill."],
    regular: ["Hello, friend. All in one piece?", "You look a little pale. Water first.", "Ah, good. Come, sit by the grill.", "Hey. How's the heart? The real one."],
    again: ["Back again. Good. Drink some water.", "Twice in a day. Everything alright?"],
    away: ["A few days away. Hope nothing's bruised.", "There you are. I was starting to wonder."],
  },
  general: [
    "First aid is mostly just paying attention.",
    "Pierre and I argue about spice. He's wrong.",
    "Jonah brings the catfish. I bring the heat.",
    "Nobody gets a lecture from me. Just a bandage.",
    "Bell peppers are sweet, hot peppers are brave. You need both.",
    "A hot meal is medicine too.",
  ],
  needs: [
    { say: "Peppers! Bell peppers! Yes. Hand them over, the grill's hungry.", when: has("pepper", "bell_pepper") },
    { say: "Fish? Trout, catfish, anything. I'll make it sing.", when: has("trout", "catfish", "bluegill") },
    "Hot meals for the shelter. Fish chowder especially.",
    "Fill the board's meal orders. People heal on full stomachs.",
    "Venison stew counts for the shelter too. Very good for the body.",
    "Eaten today? Good. Eat again.",
  ],
  story: [
    "Big cities missed too much. Here I know everyone's name.",
    "Rhea and Vince keep the station running. I keep them fed.",
    { say: "I chose a small town on purpose. Fewer people fall through the cracks.", minTalks: 3 },
    { say: "I keep a first-aid kit at the shelter. It's well stocked. Thanks to you.", minTalks: 6 },
  ],
  gift: ["For me? How kind. Let me look.", "A gift. Thank you, friend. Show me."],
  bye: ["Stay hydrated. I mean it.", "Off you go. Mind your fingers with that hoe.", "Grill's hot. Gotta go.", "Take care of yourself, friend."],
};
