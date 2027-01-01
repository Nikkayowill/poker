import type { Scene } from "../types";

/** Bruno climbed down from a big life on purpose. He learns it was the room he couldn't stand, not the work. */
export const BRUNO_SCENES: readonly Scene[] = [
  {
    opens: "Hey. Walk with me? I do the same loop every day. Bakery, Market, docks.",
    ask: "Why the same loop?",
    beats: [
      {
        say: "Because nobody's timing it. In my old life every minute had a number on it. Out here a walk is just a walk.",
        replies: [
          { label: "What was the old life?", answer: "Big house. Big job. Small me." },
          { label: "Sounds peaceful", answer: "It is. I had to quit a whole life to afford it." },
        ],
      },
      { say: "People think I fell. I didn't fall. I climbed down. Carefully. It took a doctor and two years.", replies: [{ label: "That takes nerve" }] },
      { say: "Huh. Nobody's called it that before. Usually it's 'such a waste'. Thanks." },
    ],
  },
  {
    opens: "Can I tell you something kind of embarrassing?",
    ask: "Go ahead",
    beats: [
      {
        say: "Growing up I had about thirty friends. Pool parties, the lot. When I moved out here, you know how many wrote? One. To ask if the pool house was free.",
        replies: [
          { label: "That's rough", answer: "It was useful, actually. Cleared the list." },
          { label: "What did you say?", answer: "I said it was haunted. He believed me." },
        ],
      },
      {
        say: "So when somebody's nice to me, I check their hands. What are they holding out for? It's a bad habit.",
        replies: [
          { label: "Have you checked mine?", answer: "Oh, ages ago. First walk." },
          { label: "Can we go round again?", answer: "That I can manage." },
        ],
      },
      { say: "I used to get to the docks and wonder when you'd ask me for money. Now I look round to see if you're coming." },
    ],
  },
  {
    opens: "Pablo took four coins off me at cards. Best time I've had in a year.",
    ask: "You like losing?",
    beats: [
      {
        say: "I like that it was four coins. I set a number before I sit down. When it's gone, I say goodnight and walk home.",
        replies: [
          { label: "That's discipline", answer: "It's scar tissue. Same thing, later." },
          { label: "And if you win?", answer: "Then Pablo sulks, and I walk home anyway." },
        ],
      },
      { say: "There was a time I couldn't stop at a number. Any number, of anything. Pierre knows. We don't talk about it. We just nod at each other.", replies: [{ label: "I'm glad you can now" }] },
      { say: "Me too. Every single day, me too." },
    ],
  },
  {
    opens: "So. I did a thing with an actual deadline. On purpose. Sit down, it's shocking.",
    ask: "What did you do?",
    beats: [
      {
        say: "Quinn's delivery sheets were a mess. I fixed them. Columns, totals, the works. Turns out I'm still good at it.",
        replies: [
          { label: "Did the walls close in?", answer: "That's the thing. They didn't. Nobody was standing over me." },
          { label: "Quinn must be thrilled", answer: "She said 'adequate'. Then she smiled at her clipboard." },
        ],
      },
      {
        say: "It was never the work I couldn't do. It was the room, and who was in it. I wish somebody had told me that at twenty-five.",
        replies: [
          { label: "What time did you quit?", answer: "At five. There was a whole page left." },
          { label: "Would you do it again?", answer: "I asked her to save me a seat." },
        ],
      },
      {
        say: "I do her sheets once a week now. Then my loop. Bakery, Market, docks. Coming?",
        replies: [
          { label: "All the way", answer: "Good. I like the walk back better with you." },
          { label: "Just to the bakery", answer: "Sure. I'll walk you there." },
        ],
      },
      { say: "Hang on. Let me leave my watch here." },
    ],
  },
];
