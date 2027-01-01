import { advised, evening, has, landlord, late, morning, rainy, stage, type Persona } from "../types";

export const SAM: Persona = {
  asks: { general: "How's business?", needs: "What's on the menu?" },
  hello: {
    first: ["Well, a new face. Sam. I run the inn. Soup's on, if you're hungry.", "Welcome to town. First bowl of soup's on the house. Don't tell anyone."],
    regular: [{ say: "Evening, farmer. Soup's on.", when: evening }, { say: "Late one. Kitchen's closed, but the kettle isn't.", when: late }, "Look who it is. Pull up a stool.", "Hello there. Regulars are the whole trade, you know.", { say: "Rain's good for business. Folks want somewhere warm.", when: rainy }],
    again: ["Back again. Good. Soup's still hot.", "Twice today. I'll start counting you as a regular."],
    away: ["Been a while. Your stool's still there.", "There you are. Pablo said you'd vanished."],
  },
  general: [
    { say: "A piano tuner stayed with us. Didn't get a wink of sleep till he fixed the squeak in his door.", when: (c) => c.talks >= 20 },
    { say: "Priya's been round for chairs again. I should start charging her by the leg.", when: (c) => c.talks >= 40 },
    { say: "You could wake me up at three and I'd know which room that floorboard was in.", when: (c) => c.talks >= 60 },
    { say: "A landlord who sits at my bar. I'll never be short of things to say to you now.", when: landlord },
    "Nobody ever orders the soup. Then they try it and come back.",
    "Pablo's loud. Jonah's louder. Bruno's quiet. That's a good mix.",
    "Pierre critiqued my pot pie. I've never been prouder.",
    "A good inn is mostly listening.",
    "Tomas hasn't left his road in a month. I send soup up.",
    "I can tell the whole town's mood by who's at the corner table.",
    { say: "I send my spare soup to the shelter. They send the pot back clean. Good neighbours.", when: stage("shelter", 1) },
    { say: "Had a full table down for breakfast before I'd even sliced the bread.", when: morning },
    { say: "Coats on every chair back. I've had to mop under the pegs twice.", when: rainy },
    { say: "Last few are talking low. I'm leaving the glasses till morning.", when: late },
    { say: "There's a little dent in Dad's ladle. I remember tapping it on the pot as a kid.", when: advised(0), minTalks: 10 },
    { say: "Dad wrote again. Wants to know how brown I let the onions get.", when: advised(1), minTalks: 12 },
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
    { say: "Dad let me stay up if I folded napkins. I got to hear all the late talk that way.", minTalks: 10 },
    { say: "When I first opened, I'd go upstairs and come straight back down. It was too quiet up there.", minTalks: 16 },
  ],
  matter: {
    before: [
      "My father's coming to stay. First time he'll have seen my inn. I've polished the same glass nine times.",
      "He wrote that he'll stop three nights. He never took three nights off in his life.",
    ],
    asks: "My father will want to taste the soup. Do I make his recipe, or mine?",
    advice: [
      {
        label: "Make his",
        answer: "His it is. Let's see if I remember what he did with the onions.",
        after: [
          "He took one spoonful and put the spoon down. 'That's your grandmother's,' he said. Then he ate three bowls.",
          "He went home this morning. Left his old ladle on my bar. Never said a thing about it.",
        ],
        since: "I use my father's ladle now. The soup's better for it. Don't ask me how.",
      },
      {
        label: "Make yours",
        answer: "Mine. Right. If he frowns, I'm sending him to you.",
        after: [
          "He ate the lot and asked what was in it. My father, asking me. I had to go and stand in the cellar.",
          "A letter from my father. He's been making my soup at home. 'Not bad,' he wrote. He's never written more.",
        ],
        since: "My father wants the next recipe. He underlined 'please'. I've had that letter framed.",
      },
    ],
  },
  known: {
    hello: ["There you are. I'd started pouring before you were through the door.", "Your usual? You haven't got a usual. We should fix that.", "Good, it's you. Everyone else today has wanted something."],
    home: "Well, look at that. I kept your stool. Pablo tried to sit on it twice.",
  },
  gatherings: {
    planting: "Winter regulars turn into garden people overnight. Happens every year.",
    river: "The inn's shut till sundown. Nobody sits indoors on river day.",
    harvest: "Once a year I sit down and somebody else pours. I could get used to it.",
    longnight: "I bring the big kettle out to the square. Once a year the inn comes to them.",
  },
  bye: ["Right. Soup won't stir itself.", "Come by the inn. Always a stool free.", "Take care. And eat something.", "See you around, farmer."],
};
