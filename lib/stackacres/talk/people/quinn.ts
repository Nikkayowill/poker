import { collecting, delivered, has, heard, owns, repairable, stage, type Persona } from "../types";

export const QUINN: Persona = {
  asks: { general: "How's the store?", needs: "What's low?" },
  hello: {
    first: ["You're the farmer. Quinn. I run the Market. Got two minutes? I've got one.", "Good, a new supplier. Walk with me, I'm counting."],
    regular: ["Farmer. Got two minutes? I've got one.", "Hey. Walk with me, I'm counting.", "Good, it's you. Saves me a trip.", "Clipboard says it's you. Hello."],
    again: ["Back? Good. Shelves just emptied again.", "Twice in a day. Is something wrong with the order?"],
    away: ["Haven't seen you in days. Shelves have. Greens are gone.", "There you are. I've been checking the board for you."],
  },
  general: [
    { say: "I take a break at three. Sitting down. In public. It's on the clipboard.", when: heard("quinn", 4) },
    { say: "Rhea sent me a lad to stack shelves. He counts everything twice. I've never been so happy.", when: heard("rhea", 4) },
    { say: "Bruno fixed my delivery sheets. They're adequate. They're excellent. Don't tell him I said excellent.", when: heard("bruno", 4) },
    { say: "Second round of work on the Market is done. More shelf, more people, same fair prices.", when: stage("grocery", 2) },
    { say: "The Market's finished. All three rounds. I walked every aisle twice and found nothing to write down.", when: stage("grocery", 3) },
    "Every shopper gets the same smile. Coins or vouchers.",
    "Nothing rots in my store. Nothing.",
    "I'll hire anyone who shows up on time.",
    "Cheese. Never enough cheese.",
    "The Supply Board is the town's grocery list.",
    "Thin margins, full shelves. That's the job.",
    { say: "So you're the boss now. The rule stands. Same smile for every shopper.", when: owns("market") },
  ],
  needs: [
    { say: "Peppers, tomatoes, broccoli? Those go first. Hand them over.", when: has("tomato", "bell_pepper", "broccoli", "pepper", "green_bean", "celery", "eggplant") },
    { say: "Eggs? Good. Eggs move fast.", when: has("eggs", "milk", "flour") },
    { say: "Twenty goods off the Supply Board is where I can start repairs. We're not there yet. Keep going.", when: collecting("grocery") },
    { say: "That's twenty goods delivered. Repairs are open. Gold, wood and stone, and the store gets its first fix.", when: repairable("grocery") },
    { say: "Shelves look great since the repair. Busier now, too. Good.", when: stage("grocery", 1) },
    "Flour, fresh vegetables, fish. The Supply Board has what's low.",
    "When the truck comes up short, we feel it two days later.",
  ],
  story: [
    "Big stores threw out good food every night. I quit over it.",
    "Fair price for every shopper. That's the rule.",
    { say: "Used to manage a supermarket. Never felt useful. Now I do.", minTalks: 3 },
    { say: "You're the reason I've got stock. I don't say it often. Thanks.", when: delivered(10), minTalks: 6 },
  ],
  gift: ["For me? Is it fresh? Okay, let me see.", "A gift. That's unnecessary. Show me anyway."],
  friend: {
    hello: ["Oh good, it's you. For you I've got three minutes.", "Hey. Put the clipboard down, Quinn. There. Hello."],
    close: ["You're the only person I stop counting for."],
    home: ["You're back. I didn't say I was worried. The clipboard did."],
    story: ["I don't make friends easily. I make lists. You're on a very short one.", "I managed a big supermarket once. We threw good food out every night. I quit over a skip full of bread."],
  },
  thanks: {
    loved: ["That's top shelf. I'm taking this one home.", "Fresh. Properly fresh. You know how to talk to me."],
    liked: ["Good. That won't last the evening. Thanks."],
    neutral: ["Unexpected. Kind, though. Thanks. I do have a weakness for cheese."],
    already: "That's one today already. I've logged it. Tomorrow.",
  },
  recalls: {
    loved: "I noted {gift}. Under good. It's a short list.",
    first: "First delivery to me, personally, was {gift}. I keep records.",
  },
  repairs: {
    grocery: "You paid for {round} on the Market. I've logged it under 'things I didn't have to beg for'. Thank you.",
  },
  visit: {
    call: "Quinn, at your gate. Supplier visit. I've three minutes. Maybe ten.",
    hello: ["I like to see where my stock starts. Tidy rows. I approve. It's going on the clipboard.", { say: "Eggs, laid here? Fresh today? That's what I tell customers. Nice to see it's true.", when: has("eggs") }],
  },
  gatherings: {
    planting: "The seed swap balances, near enough. I'm not auditing it. I looked. It's fine.",
    river: "Sold out of lemons by ten. I planned for it. I still sold out.",
    harvest: "I'm not counting anything at the supper. ...Forty-one plates. Fine. Now I'm not counting.",
    longnight: "The stores lasted the winter. Just. I've never been so glad to see a bare shelf.",
  },
  bye: ["Right. Deliveries.", "Back to the counter.", "Bring me tomatoes. Bye.", "Shelves won't stock themselves."],
};
