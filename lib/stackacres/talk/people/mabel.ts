import { sold } from "../sold";
import { has, heard, keeps, landlord, rainy, stage, type Persona } from "../types";

export const MABEL: Persona = {
  asks: { general: "How are your knees?", story: "Tell me about the old days" },
  hello: {
    first: ["Oh, hello, dear. You're the new farmer. Forty years I've shopped these stalls and I know every face but yours.", "Well now. A new face at the stalls. Come, let me look at you."],
    regular: ["Hello again, dear.", "Oh, there you are. I was just thinking about you.", "Hello, dear. Mind the cobbles, they're slick.", { say: "Rain, dear. I'm going slow today.", when: rainy }],
    again: ["Back again, dear? You'll wear a path.", "Twice in a day. I do like that."],
    away: ["Oh, you've been away, dear. The stalls felt quiet.", "There you are! I was starting to worry."],
  },
  general: [
    { say: "I had your {sold} for my supper, dear. Iris put some by for me. I didn't leave a crumb.", when: sold("cooked") },
    { say: "I got some of your {sold} from Iris. It's all in the pot with a bit of salt. You can't rush a pot.", when: sold("garden") },
    "I heard {lost} has gone up to the high meadow, dear. You'll miss that one. They're never just stock, whatever the men say.",
    { say: "Is it true you keep sheep now? I do love a sheep. So calm about everything.", when: keeps("sheep") },
    { say: "So you're my landlord now, dear. I've had six. You're the first who says hello.", when: landlord },
    { say: "Forty years I've shopped here, and the Market has never looked like this. You did that, dear.", when: stage("grocery", 3) },
    { say: "Vince came to test my alarm. I kept him for tea. He needed it more than the alarm did.", when: heard("vince", 4) },
    "My knees aren't what they were. The long way round suits me fine.",
    "I take the long way to the stalls just to be out.",
    "Lena came by with a loaf. That girl will be the end of my budget.",
    "Hugo and I sit on the green some afternoons. He talks, I nod.",
    "Cora's seed stall used to be a handcart, you know.",
    "I know how every vegetable on this square should feel in the hand.",
    { say: "They've put a proper floor in the Market, dear. My knees sent their thanks.", when: stage("grocery", 1) },
    { say: "I sat in the shelter kitchen and peeled potatoes. Nobody let me leave without soup.", when: stage("shelter", 1) },
  ],
  needs: [
    { say: "Are those tomatoes? Oh, they're lovely. Mine never come out half as plump.", when: has("tomato", "potato", "corn") },
    { say: "Is that cheese? Set it down, dear, let me see.", when: has("cheese", "milk", "eggs") },
    "Fresh food on the Supply Board keeps the shelves full for folks without a pantry.",
    "A good stew on the board does more for the shelter than a sermon.",
    "I buy what's freshest. Whoever grows that is doing a fine thing.",
  ],
  story: [
    "Forty years of Saturdays at these stalls. I could shop them blindfolded.",
    "My husband carried my basket. I still hold it the way he did.",
    { say: "This square was mud when I first came. Then they laid the stone.", minTalks: 3 },
    { say: "You've been kind to an old woman who talks too much. I'll remember it.", minTalks: 6 },
  ],
  repairs: {
    grocery: "You paid for {round} on the Market, dear. Forty years I've waited for somebody to. Thank you.",
  },
  matter: {
    before: [
      "The handle's come off my basket, dear. The one my husband used to carry. I've been using a bag. It isn't the same.",
      "Pablo knows a man, and Gemma has a strap. Everybody's being very kind about a basket, dear.",
    ],
    asks: "Do I have the old basket mended, dear? Or is it time I let it rest, and got a new one?",
    advice: [
      {
        label: "Have it mended",
        answer: "I hoped you'd say that. I'd have done it anyway, dear, but I hoped.",
        after: [
          "Ned stitched the handle back on, dear. You can see the join. I like that you can see it.",
          "A young man offered to carry my basket, dear. I said no. Then I said yes. It was time somebody did.",
        ],
        since: "It's a good thing to have carried for you, a basket. I'd forgotten, dear.",
      },
      {
        label: "Let it rest",
        answer: "Yes. He'd have said the same. He never liked that basket.",
        after: [
          "The old one's by my door, dear, with my gloves in it. He'd laugh. He said it was good for nothing else.",
          "My new basket came, dear. Iris wouldn't take money. There was a little cake in it, as if it had always been there.",
        ],
        since: "My new basket's had its first stain, dear. Plum. Now it's mine.",
      },
    ],
  },
  known: {
    hello: ["There you are, dear. I've been walking slowly in case.", "Oh, it's you, dear. Give me your arm as far as the well.", "Hello, my dear. I told the greengrocer you'd be along."],
    home: "Oh, my dear. Let me look at you. I took the long way round every day, to see if your gate was open.",
  },
  gatherings: {
    planting: "Another spring, dear. I always think I've seen my last, and I never have.",
    river: "I used to swim across and back, dear. Now I watch, and that's lovely too.",
    harvest: "Forty harvest suppers I've sat down to, dear. They never get old. I do.",
    longnight: "I never miss it, dear. You see the winter out, or it follows you into spring.",
  },
  bye: ["Off you go, dear. Mind the cobbles.", "Lovely talking. Take your time.", "Goodbye, dear. Come by the stalls.", "I'll see you Saturday. And every other day."],
};
