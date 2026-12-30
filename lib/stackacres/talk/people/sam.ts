import { evening, has, landlord, late, rainy, stage, type Persona } from "../types";

export const SAM: Persona = {
  asks: { general: "How's business?", needs: "What's on the menu?" },
  hello: {
    first: ["Well, a new face. Sam. I run the inn. Soup's on, if you're hungry.", "Welcome to town. First bowl of soup's on the house. Don't tell anyone."],
    regular: [{ say: "Evening, farmer. Soup's on.", when: evening }, { say: "Late one. Kitchen's closed, but the kettle isn't.", when: late }, "Look who it is. Pull up a stool.", "Hello there. Regulars are the whole trade, you know.", { say: "Rain's good for business. Folks want somewhere warm.", when: rainy }],
    again: ["Back again. Good. Soup's still hot.", "Twice today. I'll start counting you as a regular."],
    away: ["Been a while. Your stool's still there.", "There you are. Pablo said you'd vanished."],
  },
  general: [
    { say: "A landlord who sits at my bar. I'll never be short of things to say to you now.", when: landlord },
    "Nobody ever orders the soup. Then they try it and come back.",
    "Pablo's loud. Jonah's louder. Bruno's quiet. That's a good mix.",
    "Pierre critiqued my pot pie. I've never been prouder.",
    "A good inn is mostly listening.",
    "Tomas hasn't left his road in a month. I send soup up.",
    "I can tell the whole town's mood by who's at the corner table.",
    { say: "I send my spare soup to the shelter. They send the pot back clean. Good neighbours.", when: stage("shelter", 1) },
  ],
  needs: [
    { say: "Potatoes? Carrots? A pot's only as good as what goes in it.", when: has("potato", "carrot", "cabbage", "corn") },
    { say: "Meat pie fixings? Now we're talking.", when: has("meat", "flour", "cheese", "milk") },
    "Soup needs good vegetables. Anything fresh, I'll find a use.",
    "The shelter's kitchen could use hot stew. I'd send my own if I had the stock.",
    "Bring me vegetables and I'll turn them into dinner for half the street.",
  ],
  story: [
    "My father ran an inn. I swore I wouldn't. Here I am.",
    "I keep a ledger of everyone's usual order. It's rarely wrong.",
    { say: "People tell an innkeeper things they wouldn't tell their families. I keep every one.", minTalks: 4 },
    { say: "You're welcome here any time. Not just for soup.", minTalks: 7 },
  ],
  gatherings: {
    planting: "Winter regulars turn into garden people overnight. Happens every year.",
    river: "The inn's shut till sundown. Nobody sits indoors on river day.",
    harvest: "Once a year I sit down and somebody else pours. I could get used to it.",
    longnight: "I bring the big kettle out to the square. Once a year the inn comes to them.",
  },
  bye: ["Right. Soup won't stir itself.", "Come by the inn. Always a stool free.", "Take care. And eat something.", "See you around, farmer."],
};
