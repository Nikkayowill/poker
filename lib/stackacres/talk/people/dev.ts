import { has, morning, rainy, type Persona } from "../types";

/** Dev: ex-army, former farmer. Crisp, dry, bluntly honest, full of old-school farm sense. */
export const DEV: Persona = {
  asks: { general: "How goes it, Dev?", needs: "Any farm tips?" },
  hello: {
    first: ["You. New farmer. Name's Dev. Thirty years on a tractor before you were born, near enough.", "Stand still. Let me look at you. Soft hands. That'll change."],
    regular: ["Farmer. At ease.", "You. Good. How are the beds?", "Ah. Report.", { say: "Morning. You're late. Kidding.", when: morning }, { say: "Rain. Good for the soil, bad for the knees.", when: rainy }],
    again: ["Back so soon? Something wrong with the crops?", "Twice in a day. Either you like me or you're lost."],
    away: ["Gone a few days. Hope the beds didn't dry out.", "There you are. Thought you'd deserted."],
  },
  general: [
    "Knees remember every year on that tractor.",
    "Ray knows soil. Best man for it in the county.",
    "Luis plants too close. I keep telling him.",
    "Rain's coming. My joints say so.",
    "A blanket and a stew. That's a good night.",
    "Vince and I fixed a tractor once. Mostly.",
    "Elsie sits with me sometimes. Doesn't say much. Good company.",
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
  bye: ["Dismissed. Go farm.", "Right. Back to the beds.", "Carry on, farmer.", "Good talk. Short. Like it should be."],
};
