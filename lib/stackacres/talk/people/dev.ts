import { has, heard, keeps, morning, practised, rainy, stage, type Persona } from "../types";

export const DEV: Persona = {
  asks: { general: "How goes it, Dev?", needs: "Any farm tips?" },
  hello: {
    first: ["You. New farmer. Name's Dev. Thirty years on a tractor before you were born, near enough.", "Stand still. Let me look at you. Soft hands. That'll change."],
    regular: ["Farmer. At ease.", "You. Good. How are the beds?", "Ah. Report.", { say: "Morning. You're late. Kidding.", when: morning }, { say: "Rain. Good for the soil, bad for the knees.", when: rainy }],
    again: ["Back so soon? Something wrong with the crops?", "Twice in a day. Either you like me or you're lost."],
    away: ["Gone a few days. Hope the beds didn't dry out.", "There you are. Thought you'd deserted."],
  },
  general: [
    { say: "Your farming's come on. I can tell from how you carry a hoe. You've stopped fighting it.", when: practised("farming", 5) },
    { say: "You handle stock like you've done it for years. Calm hands. Can't be taught, that.", when: practised("husbandry", 5) },
    { say: "Luis keeps a lemon tree behind the compost. He thinks I don't know its name. It's Abuela.", when: heard("luis", 2) },
    { say: "Beara built a drain. I supervised. Loudly. It held.", when: heard("ivy", 3) },
    { say: "Kito's got weights in now. I showed him an army push-up. He was polite about it.", when: stage("gym", 3) },
    "Knees remember every year on that tractor.",
    "Ray knows soil. Best man for it in the county.",
    "Luis plants too close. I keep telling him.",
    "Rain's coming. My joints say so.",
    "A blanket and a stew. That's a good night.",
    "Vince and I fixed a tractor once. Mostly.",
    "Elsie sits with me sometimes. Doesn't say much. Good company.",
    { say: "Elsie's got her own spot at the bakery now. I walk past twice a day. Security.", when: heard("elsie", 4) },
    { say: "Slept sound since the station opened. Nice to have someone else on watch.", when: stage("safety", 1) },
    { say: "Saw folks eating at the shelter. Sitting down, at a table. That matters.", when: stage("shelter", 1) },
  ],
  needs: [
    "Water every bed, every day. No shortcuts.",
    "Plant, water, harvest, repeat. It's a drill. Run it.",
    "Potatoes forgive mistakes. Start there.",
    "Corn in rows, not clumps. Pollinates better.",
    "Once the beds pile up, ask Ray about a hired hand.",
    "Grow more than you need. The Supply Board takes the rest.",
    { say: "Potatoes in your bag? Good. Simple food wins wars.", when: has("potato") },
  ],
  story: [
    "Army taught me to make a bed. Farming taught me to make it count.",
    "Had my own farm once. Corn and potatoes, mostly.",
    { say: "Watching you work those beds takes me back. Good back.", minTalks: 3 },
    { say: "Not many people stop to talk to an old soldier. You do. Noted.", minTalks: 6 },
  ],
  gift: ["A gift? For me? Hand it over before I get sentimental.", "Hm. Let's see what you've got."],
  friend: {
    hello: ["There's my best recruit.", "Farmer. Pull up a crate. That's an order."],
    close: ["Good. You're here. Now it's a proper day."],
    home: ["You're back. All accounted for, then. Good."],
    story: ["I don't call many people a friend. Takes me years. You were quicker.", "Some days the fog rolls in and I can't hold a thought. Elsie sits with me till it lifts. No arguing. Best medicine I've got.", "If I'm ever sharp with you on a bad day, that's the fog talking. Not me. Noted in advance."],
  },
  thanks: {
    loved: ["Now that's proper kit. You did your homework.", "Hm. Haven't had one that good in years. Thank you."],
    liked: ["Solid. Useful. Thank you."],
    neutral: ["Hm. Appreciated. A potato would have done, you know."],
    already: "One gift per day. Regulations. Mine. Report back tomorrow.",
  },
  recalls: {
    loved: "About {gift}. Good work. I should have said so twice.",
    first: "First thing you ever handed me was {gift}. It's in my report.",
  },
  repairs: {
    safety: "You paid for {round} at the station. Good. A town should keep a watch. I sleep better for it.",
  },
  visit: {
    call: "Farmer! Dev, at your gate. Inspection. Unannounced. That's the point.",
    hello: ["Fences straight. Ground worked. You've kept good order. I'd have marked you down for the gate hinge.", { say: "Potatoes. Yours? Good size. Somebody listened to me.", when: has("potato") }, { say: "{cows} on the strength. Stock is a duty. Carry on.", when: keeps("cow") }],
  },
  gatherings: {
    planting: "Seed's in the ground by the week's end or it's late. Eat first. That's an order.",
    river: "Hottest day of the year. Drink water. I'll be checking.",
    harvest: "Mess call for the whole town. Good order, considering. Sit down, farmer.",
    longnight: "I've stood many a cold watch. Never one with this much company. Good.",
  },
  bye: ["Dismissed. Go farm.", "Right. Back to the beds.", "Carry on, farmer.", "Good talk. Short. Like it should be."],
};
