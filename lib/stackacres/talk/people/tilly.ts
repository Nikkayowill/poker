import { sold } from "../sold";
import { advised, has, landlord, late, morning, rainy, type Persona } from "../types";

export const TILLY: Persona = {
  asks: { general: "How's the mill?", needs: "Need grain?" },
  hello: {
    first: ["Oh, hi! I'm Tilly! I work at the mill. Excuse the flour.", "Hello! You brought wheat, I hope. Joking. Hi!"],
    regular: ["Oh, hi! Flour dust gets into everything.", "Hello! The wheel's turning nicely.", "Hi! Come see the mill, it's so loud and lovely.", "Hey! Careful, I'm covered in flour."],
    again: ["Oh, again! I'm still floury.", "Hi again! The wheel's going strong."],
    away: ["Where were you?! The wheel missed you.", "Oh, hi! Long time, no flour."],
  },
  general: [
    { say: "Gus thought my seven was a one. Six sacks short. We counted them twice.", when: (c) => c.talks >= 20 },
    { say: "I wash my hair at night. If I wait till morning there's flour all over the pillow.", when: (c) => c.talks >= 40 },
    { say: "When the mill stops I can hear somebody practising trumpet up the street.", when: (c) => c.talks >= 60 },
    { say: "I could smell your {sold} from the mill! Well, I couldn't. But I heard, and I imagined very hard!", when: sold("cooked") },
    { say: "You're my landlord! The house is always floury. That's not damage, that's character!", when: landlord },
    "I like the sound of the mill. It's like the town's heartbeat.",
    "Flour dust gets into everything. My hair. My tea. My dreams.",
    "Gus runs the quay. I say hi to every barge.",
    "Olive and Mateo are my best customers. Sorry, my best friends.",
    "The river never stops. Neither does the wheel. I find that comforting.",
    "I sneeze once an hour. Flour. Always flour.",
    { say: "I opened the mill early. There was a heron on the bank, right up close!", when: morning },
    { say: "We're keeping the sacks well back from the door. Look at my sleeves!", when: rainy },
    { say: "I can hear the wheel from bed if I leave the window open a crack.", when: late },
    { say: "Otto wrapped his biscuit in a bit of blue paper. I've kept it!", when: advised(0), minTalks: 10 },
    { say: "Otto got the whole crew waving today! Even Gus saw it!", when: advised(1), minTalks: 12 },
  ],
  needs: [
    { say: "Wheat! If you've a Workshop, the Feed Grinder makes it flour. Or sell it at the Grain Elevator.", when: has("wheat") },
    { say: "Flour already? You're ahead of me.", when: has("flour") },
    "The mill turns wheat into flour. The bakers turn flour into bread. It all starts with you.",
    "More wheat means more flour means more bread for the shelter. That's the whole chain.",
  ],
  story: [
    "I grew up by this river. The mill was my playground.",
    "I wanted to be a baker. I ended up the miller. Close enough.",
    { say: "When it's quiet, I like to sit by the wheel and just listen.", minTalks: 3 },
    { say: "You grow it, I grind it, they bake it. I like being a link.", minTalks: 6 },
    { say: "We used to race sticks down the river. Mine got caught in the reeds and I went in after it, shoes and all.", minTalks: 10 },
    { say: "I still bake on my days off. I like getting the dough off my fingers in one big piece.", minTalks: 16 },
  ],
  matter: {
    before: [
      "There's one barge that never waves back! Every week I wave and wave! Nothing!",
      "I painted a sign for the quiet barge! It says HELLO! He looked at it! He LOOKED at it!",
    ],
    asks: "I could bake the quiet bargeman a biscuit and throw it to him! Or is that too much? Is it too much?",
    advice: [
      {
        label: "Throw the biscuit",
        answer: "I'm going to throw it SO carefully!",
        after: [
          "I threw it! It went in the river! He laughed so hard he nearly went in after it!",
          "He threw one BACK! It had currants in! His name's Otto and he's just shy!",
        ],
        since: "Otto and I swap a biscuit every week now! Gus says it isn't proper trade! It is!",
      },
      {
        label: "Just keep waving",
        answer: "Just wave. Okay! I can do that! I'm very good at waving!",
        after: [
          "He lifted one finger off the rope today! ONE FINGER! That's practically a hug!",
          "A whole wave! Both hands! His name's Otto and he's just shy!",
        ],
        since: "Otto waves first now! I pretend I haven't seen him, so I can be surprised!",
      },
    ],
  },
  known: {
    hello: ["It's you, it's you! I saw your hat from the wheel!", "Hi! I dusted a chair for you! It's already floury again!", "Oh good! I've been saving things up to tell you!"],
    home: "You're BACK! I waved at the road every day in case it was you! It was mostly Hank!",
  },
  gatherings: {
    planting: "Soon there'll be wheat, and then flour, and then EVERYTHING. I love the start!",
    river: "The wheel turns slower when the river's low. Gives me the afternoon off!",
    harvest: "This whole table started as flour! I helped! I'm so proud I could burst!",
    longnight: "The wheel's iced up, so I'm free! I've had three cups of something hot!",
  },
  bye: ["Bye! Mind the wheel!", "Come back when you've got wheat!", "Bye bye! Wash the flour off!", "See you at the mill!"],
};
