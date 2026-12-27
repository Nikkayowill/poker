/** What two people on the farm say to each other when they stop for a chat. */

export type Topic = "hens" | "well" | "pond" | "sky" | "supper" | "farmer" | "work" | "pair" | "town";

export interface Line {
  who: string;
  text: string;
  at: number;
}

export interface Chat {
  topic: Topic;
  lines: Line[];
  duration: number;
}

type SharedTopic = Exclude<Topic, "pair" | "town">;
interface Voice {
  topics: Record<SharedTopic, { open: string[]; reply: string[] }>;
  rainySky?: { open: string[]; reply: string[] };
  nod: string[];
}

const VOICES: Record<string, Voice> = {
  ray: {
    nod: ["Mm.", "Yup.", "Fair enough."],
    topics: {
      hens: { open: ["Hens are laying. That's a good day.", "That brown hen's the boss. Don't tell her."], reply: ["Feed them right, they pay you back.", "Hens don't care what day it is."] },
      well: { open: ["Well's running cold and clean.", "Drew water before the sun was up."], reply: ["Good water's half of farming.", "My father dug that well. Still going."] },
      pond: { open: ["Fish are rising. Somebody catch supper.", "Pond's calm this morning."], reply: ["Fish know when you're in a hurry.", "Catch enough for the shelter, too."] },
      sky: { open: ["Clear sky. Good for the hay.", "Wind's coming round from the east."], reply: ["We'll get the work in before it turns.", "Can't change the sky. Just work under it."] },
      supper: { open: ["Stew's on. Come eat.", "Smells like somebody made biscuits."], reply: ["Nothing beats a hot plate after chores.", "Make extra. Somebody's always hungry."] },
      farmer: { open: ["Our farmer's getting the hang of it.", "Kid works harder than I did at that age."], reply: ["Soil's in good hands.", "Teach them right, they teach the next one."] },
      work: { open: ["Chores won't do themselves.", "Up at five. Always have been."], reply: ["Slow and steady gets it done.", "Work first. Then we sing."] },
    },
    rainySky: { open: ["Rain's good for the ground. Bad for my knees.", "Barn work today. Rain's settled in."], reply: ["Let it soak. The beds need it.", "Stay dry. The hens will wait."] },
  },
  pierre: {
    nod: ["Sì.", "Allora.", "Hm. Okay."],
    topics: {
      hens: { open: ["Fresh eggs. This is how pasta starts.", "These hens eat better than I used to."], reply: ["A good egg needs nothing. Maybe salt.", "Respect the hen, respect the egg."] },
      well: { open: ["Cold water, good water. Pasta water.", "My nonna would love this well."], reply: ["Simple things. That's the whole secret.", "Water first. Then everything else."] },
      pond: { open: ["Bring me a trout. I'll show you something.", "Fish this fresh needs lemon. Nothing else."], reply: ["Just don't overcook it. Please.", "Fresh fish forgives a lot. Not everything."] },
      sky: { open: ["Nice light. Tomatoes love this.", "Good sun for ripening, eh?"], reply: ["The weather cooks before we do.", "Sun does the work. I take the credit."] },
      supper: { open: ["Who's hungry? I made too much. Always.", "Sauce has been going since noon."], reply: ["Sit, sit. Eat while it's hot.", "Food is better when people need it."] },
      farmer: { open: ["The farmer grows a good tomato.", "This one brings me real ingredients."], reply: ["With produce like this, I can cook again.", "Good soil, good cook. Easy math."] },
      work: { open: ["Back at a stove. Feels right.", "I burned one batch. Only one. Today."], reply: ["One dish at a time. That's enough.", "Not the old kitchen. Maybe better."] },
    },
    rainySky: { open: ["Rain day. Perfect for a long sauce.", "Nobody fights over the porch in the rain."], reply: ["Stay under the roof. I'll make soup.", "Rain means soup. Always."] },
  },
  ivy: {
    nod: ["Oh, totally.", "Right!", "Ooh, okay."],
    topics: {
      hens: { open: ["The coop door sticks. I can fix the hinge.", "Have you seen how the hens line up? Neat."], reply: ["Good airflow makes happy hens.", "I'm sketching a better nesting box."] },
      well: { open: ["This well's stonework is so tidy.", "A pipe from here would save us trips."], reply: ["Gravity does the work. I love that.", "Old builders knew their stuff."] },
      pond: { open: ["The pond drains east. Did you notice?", "A little dock right there would be perfect."], reply: ["Water always finds the easy way.", "I'll draw it up tonight."] },
      sky: { open: ["Clear day. Perfect for measuring.", "Nice breeze. Good for drying seed."], reply: ["I'll take a clear day over a puzzle. Almost.", "Sun's out. Let's get the beds done."] },
      supper: { open: ["I'm starving. Is that biscuits?", "Pierre made extra. He always does."], reply: ["Save me a plate, please!", "Food tastes better after hoeing."] },
      farmer: { open: ["Our farmer's rows are getting so straight.", "Happy to lend a hand out there."], reply: ["Ask me anything about watering. Anything.", "No pay needed. I like helping."] },
      work: { open: ["Hoed six beds. Want to see?", "I have a plan for the shelter roof."], reply: ["One problem at a time. Then the next.", "This is better than any homework."] },
    },
    rainySky: { open: ["Rain test! Let's see where it pools.", "Greenhouse day. I don't mind one bit."], reply: ["The gutters held. I'm so proud.", "Perfect weather for a brainteaser."] },
  },
};

const PAIRS: Record<string, [string, string][][]> = {
  "ivy|pierre": [
    [["pierre", "Beara, taste this. Honest answer."], ["ivy", "It's perfect. Can I have the recipe?"], ["pierre", "Maybe. If you fix my oven door."]],
    [["ivy", "Your kitchen layout wastes steps."], ["pierre", "My kitchen has a soul, not a layout."], ["ivy", "It can have both!"]],
  ],
  "ivy|ray": [
    [["ivy", "Ray, how deep do the old drains go?"], ["ray", "Deeper than I wanted to dig."], ["ivy", "I'll map them. You'll see."]],
    [["ray", "You're here early."], ["ivy", "The beds won't hoe themselves!"], ["ray", "That's my line."]],
  ],
  "pierre|ray": [
    [["ray", "Smells good."], ["pierre", "Your carrots. My hands. Teamwork."], ["ray", "Make extra for the shelter."]],
    [["pierre", "Ray, you ever cook?"], ["ray", "Stew. Same stew. Forty years."], ["pierre", "Then you are a master. Of one dish."]],
  ],
};

const ORDER: SharedTopic[] = ["hens", "well", "pond", "sky", "supper", "farmer", "work"];

function topicsFor(hour: number): SharedTopic[] {
  return ORDER.filter((topic) => topic !== "supper" || (hour >= 11 && hour < 20));
}

function hasRainySky(voice: Voice): boolean {
  return (voice.rainySky?.open.length ?? 0) > 0 && (voice.rainySky?.reply.length ?? 0) > 0;
}

function readMs(text: string): number {
  return 1300 + text.length * 32;
}

export function composeChat(a: string, b: string, hour: number, random: () => number, lastTopic?: Topic, rainy = false): Chat | null {
  const first = VOICES[a];
  const second = VOICES[b];
  if (!first || !second) return null;
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];
  const exchanges = PAIRS[[a, b].sort().join("|")];
  let texts: [string, string][];
  let topic: Topic;
  if (exchanges && lastTopic !== "pair" && random() < 0.5) {
    topic = "pair";
    texts = pick(exchanges);
  } else {
    const wetSky = rainy && hasRainySky(first) && hasRainySky(second);
    const options = topicsFor(hour).filter((option) => option !== lastTopic && (option !== "sky" || !rainy || wetSky));
    const shared: SharedTopic = pick(options);
    topic = shared;
    const [opener, replier, openVoice, replyVoice] = random() < 0.5 ? [a, b, first, second] : [b, a, second, first];
    const linesOf = (voice: Voice) => (shared === "sky" && wetSky && voice.rainySky ? voice.rainySky : voice.topics[shared]);
    texts = [
      [opener, pick(linesOf(openVoice).open)],
      [replier, pick(linesOf(replyVoice).reply)],
    ];
    if (random() < 0.4) texts.push([opener, random() < 0.5 ? pick(openVoice.nod) : pick(linesOf(openVoice).reply)]);
  }
  const lines: Line[] = [];
  let at = 0;
  for (const [who, text] of texts) {
    lines.push({ who, text, at });
    at += readMs(text);
  }
  return { topic, lines, duration: at };
}

export function allLines(): { who: string; topic: Topic; text: string }[] {
  const shared = Object.entries(VOICES).flatMap(([who, voice]) => [
    ...ORDER.flatMap((topic) => [...voice.topics[topic].open, ...voice.topics[topic].reply].map((text) => ({ who, topic, text }))),
    ...[...(voice.rainySky?.open ?? []), ...(voice.rainySky?.reply ?? [])].map((text) => ({ who, topic: "sky" as Topic, text })),
  ]);
  const nods = Object.entries(VOICES).flatMap(([who, voice]) => voice.nod.map((text) => ({ who, topic: "work" as Topic, text })));
  const paired = Object.values(PAIRS).flatMap((list) => list.flatMap((lines) => lines.map(([who, text]) => ({ who, topic: "pair" as Topic, text }))));
  return [...shared, ...nods, ...paired];
}

export function pairKeys(): string[] {
  return Object.keys(PAIRS);
}

export function talkers(): string[] {
  return Object.keys(VOICES);
}
