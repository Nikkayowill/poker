import { sold } from "../sold";
import { advised, evening, has, heard, landlord, late, morning, rainy, type Persona } from "../types";

export const OLIVE: Persona = {
  asks: { general: "Been up long?", needs: "How's the baking?" },
  hello: {
    first: ["Oh, hello! I'm Olive. Up before the birds, and glad of it.", "Welcome! You smell the bread? That's me."],
    regular: [
      "Hello, love. Loaf's just out.", "Oh, hello! Come in, it's warm.", { say: "Morning! You're up early. I like that.", when: morning }, "Hello, farmer. How's the soil?",
      { say: "Can't sleep, love? I've been lying there working out how much flour I've got left.", when: late },
    ],
    again: [
      "Back again! Another loaf?", "Twice in a day. You're a regular.",
      { say: "Still up, love? I've got flour in my hair, haven't I?", when: late },
    ],
    away: ["Oh, you've been away! The oven missed you.", "There you are, love. I was beginning to worry."],
  },
  general: [
    { say: "Lena gets the heel of the loaf. Unless I get hungry first.", when: (c) => c.talks >= 20 },
    { say: "That first tray goes in while the streetlights are still on.", when: (c) => c.talks >= 40 },
    { say: "Mateo leaves a little thumbprint on one roll. I used to think I was doing that.", when: (c) => c.talks >= 60 },
    { say: "Gus says there's {sold} of yours in at the elevator. That'll be bread before the week's out.", when: sold("grain") },
    { say: "You own my little place now. I'll leave a loaf on the step, same as I did for the last one. Habit.", when: landlord },
    { say: "Mateo slept till six. We took the first bake. The bread was fine and so was he. Don't tell him it was easy.", when: heard("maya", 4) },
    "Loaf came out better than yesterday's. I'll take it.",
    "Flour's the whole game.",
    "Mateo does cakes, I do loaves. We never fight. Much.",
    "Up before the birds, and glad of it.",
    "A cold morning and a warm oven. Best arrangement there is.",
    "Lena eats half my samples. I let her.",
    { say: "Since four, love. Had the first loaf out before the kettle boiled a second time.", when: morning },
    { say: "Long enough to get soaked coming in. My stockings are drying by the oven.", when: rainy },
    { say: "Since before dawn. I sat down after tea and woke up with my knitting on the floor.", when: evening },
    { say: "Up early enough for Mum's loaf. I still picture Lena's hand when I measure the flour.", when: advised(0) },
    { say: "I was up early copying my recipe onto clean paper. The honey stuck two pages together.", when: advised(1) },
  ],
  needs: [
    { say: "Flour! Eggs! Milk! Bring them in, bring them in.", when: has("flour", "eggs", "milk") },
    { say: "Wheat? That's next year's bread. Thank you.", when: has("wheat") },
    "Wheat makes flour makes bread. The whole town runs on it.",
    "Bread for the shelter. I make extra every day. More wheat means more loaves.",
  ],
  story: [
    "I learned to bake from my mother. She had a wood oven that smoked.",
    "I like the hour before dawn. It's the only quiet I get.",
    { say: "I've baked for every wedding in this town. And a few funerals.", minTalks: 4 },
    { say: "You grow what I bake. Between us, we feed this place.", minTalks: 7 },
  ],
  matter: {
    before: [
      "I found my mother's bread book at the back of a drawer, love. Half of it's butter stains. The other half's in code.",
      "'A handful, then a bit,' she wrote. Whose handful, love? She had tiny hands. I've made it six ways.",
    ],
    asks: "I can't get my mother's loaf right, love. Do I keep trying for hers, or make it my own way?",
    advice: [
      {
        label: "Keep trying for hers",
        answer: "Aye. She'd be cross if I gave up before breakfast.",
        after: [
          "Lena's got small hands. I had her measure the handful. Love, I took one bite and I was seven years old.",
          "I've written it down properly. 'One Lena-handful.' Whoever finds the book next can puzzle over that.",
        ],
        since: "I bake my mother's loaf on quiet mornings, love. It never goes on the counter. That one's for family.",
      },
      {
        label: "Make it your own",
        answer: "Hm. She did always say her own mother's was too salty.",
        after: [
          "More honey, and I left out the smoke. It isn't hers, love. It's good, though. It's very good.",
          "I wrote mine in the back of her book, under hers. Same butter stains. It looks like it was always there.",
        ],
        since: "Mateo wants the recipe from the back of the book. I said he'll have to wait till I'm gone. He said he'd wait. Cheek.",
      },
    ],
  },
  known: {
    hello: ["There's my farmer. I'd know that knock anywhere, love.", "Oh good, it's you, love. Mind, I'll put you to work.", "Hello, love. I turned round before you spoke. I just knew."],
    home: "Oh, love. Come here. I've been setting out one roll too many every morning. That one's yours.",
  },
  gatherings: {
    planting: "First spring loaf's on the table. Mateo's shouting about his. Mine's quieter.",
    river: "No baking in this heat. I brought yesterday's loaf and nobody's complained.",
    harvest: "My loaves are at the far end. Mateo's are louder. Mine are better. Don't tell him.",
    longnight: "Last loaf of the winter. I always bake it a little sweeter, to send it off.",
  },
  bye: ["Off you go, love. Mind the heat.", "Come by early. The first loaf is the best.", "Bye now. Eat something warm.", "Take a roll for the road."],
};
