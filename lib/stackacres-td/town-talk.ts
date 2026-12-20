/**
 * What the Town Square's people say to each other, made up as they go.
 *
 * A line comes from what is true at the moment (hour, place, who is about, market day, whether the farmer
 * is near) and from the speaker's own voice, not from a fixed exchange between two named people. Ray,
 * Pierre and Ivy keep their written lines in npc-talk.ts.
 */

import { displayName } from "@/lib/stackacres/display-names";
import type { Chat, Line } from "./npc-talk";

export type Period = "dawn" | "morning" | "midday" | "afternoon" | "evening" | "night";

export function periodOf(hour: number): Period {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h >= 22) return "night";
  if (h < 7.5) return "dawn";
  if (h < 11) return "morning";
  if (h < 14) return "midday";
  if (h < 17.5) return "afternoon";
  return "evening";
}

/** Another person in the same place, as far as the speaker can see. */
export interface Nearby {
  name: string;
  /** What they are doing: a chore, "walk", or "idle". */
  doing: string;
  /** The kind of place they are keeping (a station's tail: "stalls", "bakery"), when they are at one. */
  place?: string;
}

/** What is true when two people meet. */
export interface Moment {
  hour: number;
  /** The farm's day number. */
  day: number;
  /** Where the speaker is standing, by the tail of their station's name. */
  place?: string;
  /** Others about, other than the two talking. */
  nearby: readonly Nearby[];
  /** The farmer is close enough to overhear. */
  farmerNear: boolean;
  /** How many times these two have already spoken or greeted today. */
  metToday: number;
  /** The last supply bus left short, so the shelves in town are thin. */
  shelvesBare?: boolean;
  /** Today is a rainy day (lib/stackacres/weather.ts). */
  rainy?: boolean;
}

type Voice = "warm" | "brisk" | "dry" | "shy" | "bright" | "gruff" | "gentle" | "wry";

interface Persona {
  voice: Voice;
  /** What they do, for a line about the day's work. */
  work: readonly string[];
  /** What they say to the farmer when it is their trade: an offer or a question. */
  offer?: readonly string[];
  /** A word they like to close on. */
  fond?: string;
}

const PERSONAS: Record<string, Persona> = {
  cora: {
    voice: "warm",
    work: ["Wheat seed's going faster than I can bag it.", "Carrot seed's running low. I'll need more by tomorrow.", "Everyone wants seed the minute it's planting weather."],
    offer: ["Looking for seed? I've got it fresh.", "Need seed, farmer? Stall's open.", "Wheat's in, if you're planting."],
  },
  hank: {
    voice: "brisk",
    work: ["Piglets are up a coin this week.", "A fat steer pays for the whole month.", "Feeder prices are all over the place."],
    offer: ["Got stock to sell, farmer?", "Young stock or fat stock, I'm buying.", "Pigs and steers, I'm your man."],
  },
  iris: {
    voice: "bright",
    work: ["Eggs are the first thing to go.", "Everyone wants flour at once.", "Shelves empty faster than I can stack them."],
    offer: ["Anything for the shelves, farmer?", "Eggs, milk, wool, I'll take it.", "Come by the store, I'm buying."],
  },
  gus: {
    voice: "gruff",
    work: ["Grain's heavy this year.", "Wheat came in damp. Turned it twice.", "Quay's busy. Mill's busier."],
    offer: ["Grain by the load. I weigh it fair.", "Wheat, corn, flour. Bring it down.", "Got grain? Quay's open."],
  },
  mabel: {
    voice: "gentle",
    work: ["Forty years I've shopped these stalls.", "My knees aren't what they were.", "I take the long way round, just to be out."],
    fond: "the stalls",
  },
  priya: {
    voice: "bright",
    work: ["I'm trying every stall before I buy a thing.", "Planning a big supper tonight.", "My list is longer than my arm."],
  },
  lena: {
    voice: "warm",
    work: ["I can never walk past the bakery.", "Spent half my wages on bread this week.", "Someone has to taste everything first."],
  },
  tomas: {
    voice: "dry",
    work: ["The clothesline's full again.", "Quiet up my end of the road.", "Nothing happens up my end. Suits me."],
  },
  sam: {
    voice: "wry",
    work: ["The Wheatsheaf's got a new barrel on.", "Nobody ever orders the soup.", "Regulars are the whole trade."],
  },
  felix: {
    voice: "bright",
    work: ["Never could sit still, me.", "Race you to the bridge.", "I've walked this square four times already."],
  },
  ned: {
    voice: "dry",
    work: ["A good hem is an art.", "My needle's got a mind of its own.", "Coats don't mend themselves."],
  },
  olive: {
    voice: "warm",
    work: ["Loaf came out better than yesterday's.", "Flour's the whole game.", "Up before the birds, and glad of it."],
  },
  hugo: {
    voice: "gruff",
    work: ["Sat on this green before the bridge was stone.", "Used to know every face in this square.", "Plenty to see if you sit still long enough."],
  },
  winnie: {
    voice: "gentle",
    work: ["Quiet in the churchyard. It always is.", "The bees have found the lavender.", "Someone has to tend the old stones."],
  },
  tilly: {
    voice: "bright",
    work: ["The wheel's turning nicely.", "Flour dust gets into everything.", "I like the sound of the mill."],
  },
  // The personality board's people, written from Kayo's persona list (~/Documents/CharacterPersonalities list).
  ada: {
    voice: "dry",
    work: ["Hall's warm. That's why I'm here.", "Don't need help. Thanks, though.", "Board says blankets are short again.", "I'm fine. Really."],
  },
  bruno: {
    voice: "wry",
    work: ["Slow morning. Best kind.", "Bakery, grocery, docks. That's my route.", "Work's done by noon. I like it that way.", "Fresh air beats any office."],
    fond: "a slow walk down to the docks",
  },
  dev: {
    voice: "brisk",
    work: ["Beans want staking. Somebody tell Luis.", "Soil's too wet. Wait two days.", "Walked the bridge twice. Good for the legs.", "We used to plant by the moon. Still works."],
  },
  elsie: {
    voice: "shy",
    work: ["Warm dough rises faster. That's the yeast.", "There's a cat by the bakery. I named her.", "I like it quiet here in the mornings.", "Butter should be cold for biscuits."],
    fond: "the bakery cat",
  },
  gemma: {
    voice: "brisk",
    work: ["That coat's worn thin. Bring it by.", "Hemmed three interview suits today.", "Wool's the best thing for winter.", "Stand up straight. We'll get you hired."],
    offer: ["The Supply Board takes blankets. Bring some.", "Cloth and wool keep this town warm, farmer.", "Got a cured pelt? That's a winter coat."],
    fond: "a well-made coat",
  },
  jonah: {
    voice: "bright",
    work: ["Catfish were bitin' like crazy this mornin'!", "River's my best friend. Don't tell nobody.", "Caught three. Lost two. Still a good day!", "Shelter kitchen gets my best fish."],
    fond: "fishin' at sunup",
  },
  kiko: {
    voice: "warm",
    work: ["One rep, one day at a time.", "Shoulders back. Good posture is free.", "Stretch first. Always stretch first.", "Strong body, strong mind. Both together."],
    fond: "an early run on the green",
  },
  luis: {
    voice: "gentle",
    work: ["Tomatoes are almost there. Patience.", "Ten minutes and I'll teach you to plant.", "Garden boxes go to the grocery today.", "Always got seeds in my pocket."],
    offer: ["Fresh greens go far. The board takes them.", "Spare vegetables? Families need them."],
    fond: "the garden beds in spring",
  },
  maya: {
    voice: "bright",
    work: ["You rush the dough, you get a brick.", "Up at four. Ovens don't light themselves.", "Give people time to rise. Like bread.", "One more coffee and I'm a new man."],
    fond: "the smell of the first loaf",
  },
  pablo: {
    voice: "wry",
    work: ["Odds say rain by Friday.", "Hauled cloth for Gemma all morning.", "Supply Board reads like an odds sheet.", "I hear everything at the inn."],
  },
  quinn: {
    voice: "brisk",
    work: ["Eggs, milk, flour. Shelves look good.", "Fair price for every shopper. That's the rule.", "Clipboard says we're low on greens.", "Nothing good goes to waste in my store."],
    offer: ["Check the Supply Board, farmer. We need stock.", "Fresh crops sell fast here. Keep them coming."],
  },
  rhea: {
    voice: "brisk",
    work: ["Quiet night by the bridge. That's good.", "Checked the benches. Everyone's alright.", "Shelter's got beds tonight. Pass it on.", "Rolls from the bakery, end of shift."],
  },
  uma: {
    voice: "gentle",
    work: ["This well is older than the town hall.", "Tea by the bench, if you need a sit.", "The beds remember who tends them.", "Ray sings a fine bass on Sundays."],
    fond: "a pot of tea by the well",
  },
  vince: {
    voice: "gruff",
    work: ["Checked three smoke alarms already.", "That woodstove needs a new pipe.", "Old wiring scares me more than fire.", "Safe house is a happy house."],
  },
  yusuf: {
    voice: "warm",
    work: ["Drink some water. Paramedic's orders.", "Pepper fish on the quay grill tonight.", "Scraped knee? I've got a kit.", "Everybody eats. That's the rule."],
  },
  ray: { voice: "gruff", work: ["Always one more job.", "Hay's in. Good week."] },
  pierre: { voice: "warm", work: ["Real tomatoes. Finally.", "A kitchen needs people to feed."] },
  ivy: { voice: "bright", work: ["I'm mapping the town's drains. For fun.", "This square needs better benches."] },
};

const FALLBACK: Persona = { voice: "warm", work: ["Busy day.", "Always something."] };

/** What to call a kind of place in a sentence, and what is worth saying about it. */
interface PlaceTalk {
  name: string;
  open: readonly string[];
  reply: readonly string[];
}

const PLACES: Record<string, PlaceTalk> = {
  stalls: {
    name: "the stalls",
    open: ["Good lot of fruit out today.", "Prices at the stalls crept up again.", "Don't buy at the first stall. Ever.", "The plums here are worth the walk."],
    reply: ["I never do.", "They always do, don't they?", "Everything looks fresh, at least.", "You'd know better than most."],
  },
  stall: {
    name: "the stalls",
    open: ["Stall's been busy.", "Nobody haggles like they used to.", "A good morning for the stalls."],
    reply: ["That's good to hear.", "Busy's better than quiet.", "Haggling is half the fun."],
  },
  cross: {
    name: "the old cross",
    open: ["The old cross has stood here longer than anyone can say.", "Pigeons have claimed the old cross again.", "Funny how nobody ever remembers who put it up."],
    reply: ["Somebody always knows. Just never me.", "They'll outlast us all.", "I like it where it is."],
  },
  board: {
    name: "the noticeboard",
    open: ["Anything new on the noticeboard?", "Somebody's lost a goat again.", "Half the notices are older than I am."],
    reply: ["It's always the same goat.", "I stopped reading it years ago.", "Someone should clear it off."],
  },
  well: {
    name: "the well",
    open: ["Well's cold as ever.", "Sweetest water in the valley, that.", "I still draw a bucket for the walk home."],
    reply: ["Tastes of stone and rain.", "Never once run dry.", "That's the proper way."],
  },
  bench: {
    name: "the benches",
    open: ["Best seat in the square, this.", "A bench is the only honest furniture.", "Could sit here all afternoon."],
    reply: ["Budge up, then.", "Nobody ever does.", "Somebody ought to."],
  },
  bakery: {
    name: "the bakery",
    open: ["Smell that? The ovens have been going since dawn.", "That's today's loaf, still warm.", "I can't walk past the bakery."],
    reply: ["Nobody can.", "I've tried. I've failed.", "That crust, though."],
  },
  table: {
    name: "the bakery",
    open: ["Bread's out. It won't last the hour.", "Still warm, all of it.", "Don't tell the baker I counted the rolls."],
    reply: ["They never last, do they?", "I'll take two.", "Never tell the baker anything."],
  },
  grocery: {
    name: "the grocery",
    open: ["The grocery's busy again.", "They stock everything these days.", "I only went in for one thing."],
    reply: ["That's how it starts.", "It's the queues I mind.", "You always come out with ten."],
  },
  store: {
    name: "the general store",
    open: ["The store's been steady.", "Someone buys every last egg.", "Shelves look full, for now."],
    reply: ["For now.", "Not for long, I'd guess.", "Good for trade."],
  },
  inn: {
    name: "the Wheatsheaf",
    open: ["The Wheatsheaf's quiet for once.", "That barrel's been good this week.", "Good place to sit out of the wind."],
    reply: ["It won't stay quiet.", "I'll take your word for it.", "Quiet's better than loud."],
  },
  hall: {
    name: "the market hall",
    open: ["It's cool under these arches.", "That roof's older than the town.", "They don't build halls like this now."],
    reply: ["It'll see us all out.", "Handy in the rain, though.", "Nobody ever fixes the clock."],
  },
  road: {
    name: "the north road",
    open: ["Quiet up this end.", "Nice walk, the north road.", "Gets the morning sun first, this road."],
    reply: ["Peaceful, too.", "I don't mind the quiet.", "That's why I take it."],
  },
  quay: {
    name: "the quay",
    open: ["River's running high.", "Gulls have been at the crates again.", "Always something coming in at the quay."],
    reply: ["They'll steal your lunch.", "Weather's turned that way.", "Busy enough for me."],
  },
  river: {
    name: "the river",
    open: ["Nothing's biting. Nothing ever bites.", "Been here since breakfast, and not a nibble.", "The trout like it under the bridge."],
    reply: ["It's the waiting I come for.", "You'd have to be patient.", "I don't mind. Not much."],
  },
  bridge: {
    name: "the bridge",
    open: ["Always a breeze on the bridge.", "Best view of the river from here.", "Stood here an hour, watching the water."],
    reply: ["Nothing better to do?", "I could say the same.", "Time well spent."],
  },
  allotments: {
    name: "the allotments",
    open: ["Beans are coming on nicely.", "Slugs have been at the lettuce.", "Everything grows better in the allotments."],
    reply: ["Slugs win in the end.", "That's the soil.", "Give it a week."],
  },
  market: {
    name: "the market",
    open: ["Good spot to see everyone.", "Market's got its own weather.", "Never a quiet corner at the market."],
    reply: ["You can hear it from the bridge.", "That's the fun of it.", "I come for the noise."],
  },
  beds: {
    name: "the allotments",
    open: ["Beans are coming on nicely.", "Slugs have been at the lettuce.", "Everything grows better in the allotments."],
    reply: ["Slugs win in the end.", "That's the soil.", "Give it a week."],
  },
  tailor: {
    name: "the tailor's",
    open: ["Needle and thread, that's all it is.", "Someone has to mend what the rest of us tear.", "Cloth is half patience."],
    reply: ["More than half.", "We'd all be in rags.", "I couldn't do it."],
  },
  green: {
    name: "the west green",
    open: ["Quiet corner, this.", "Nobody ever comes out to the green.", "Best view of the old church from here."],
    reply: ["That's why I like it.", "More for us, then.", "It does look well."],
  },
  church: {
    name: "the church",
    open: ["Peaceful out here.", "That tower's leaned a little since I was young.", "Bells are due a polish."],
    reply: ["It has, a bit.", "Not for me to say.", "Somebody should."],
  },
  yard: {
    name: "the churchyard",
    open: ["Peaceful out here.", "Bees love the lavender by the wall.", "Every stone has a story."],
    reply: ["Mostly sad ones.", "I like the quiet.", "Somebody should write them down."],
  },
  mill: {
    name: "the mill",
    open: ["The wheel's turning nicely.", "Flour dust gets into everything.", "That wheel never stops, does it."],
    reply: ["Not till the river does.", "Bread's made of it, mind.", "I like the sound."],
  },
};

const PERIOD_OPEN: Record<Exclude<Period, "night">, readonly string[]> = {
  dawn: ["Early start today.", "Barely light and we're both up.", "Dew's still on everything.", "Mist's coming off the river.", "Birds are barely awake.", "Cold hands this early."],
  morning: ["Good morning for it.", "Morning's slipping by already.", "Nice and bright out.", "Feels like it'll be a long day.", "Sun's up and so is everyone.", "Not a cloud about."],
  midday: ["Sun's right overhead.", "Is it lunch already?", "Nobody gets anything done at noon.", "I could eat a horse.", "Shade's worth its weight.", "My stomach keeps checking the clock."],
  afternoon: ["Afternoon's dragging.", "Light's getting long already.", "Third cup of tea and I'm still sleepy.", "Hard to believe it's half over.", "Shadows are stretching.", "Time for something sweet."],
  evening: ["Lamps will be lit soon.", "Nice light this evening.", "Supper's on in half the houses.", "Another day nearly done.", "Chimneys are starting up.", "The square empties out about now."],
};

const PERIOD_REPLY: Record<Exclude<Period, "night">, readonly string[]> = {
  dawn: ["I like it this early.", "Somebody has to be.", "I haven't had my tea yet.", "Quiet, isn't it?", "Best hour of the day."],
  morning: ["It's a good one.", "They go quick, mornings.", "Can't complain.", "Makes a change from rain.", "I'll take it."],
  midday: ["Lunch can't come soon enough.", "Too hot to think.", "Don't say that to the bakery.", "I've been watching the clock.", "Sit in the shade, then."],
  afternoon: ["Mine too.", "I keep checking the clock.", "Wake me at supper.", "Nearly there.", "Stay awake, now."],
  evening: ["Always goes too fast.", "I'm ready for my chair.", "Smells like somebody's stew.", "Tomorrow's another one.", "Time to put my feet up."],
};

/** Rain talk: a rainy day adds a "weather" subject to what two people can talk about. */
export const RAIN_OPEN: readonly string[] = [
  "Proper soaker today.",
  "Rain again. Good for the gardens.",
  "Should've brought a coat.",
  "Everyone's under the awnings.",
  "Puddles everywhere by the stalls.",
  "Smells like wet stone out here.",
];
export const RAIN_REPLY: readonly string[] = [
  "The gardens will thank it.",
  "I'm drenched already.",
  "Stay dry, now.",
  "It'll blow over by supper.",
  "Good day for soup.",
  "Mind the puddles.",
];

/** Lines above that only make sense on a dry day. A rainy day leaves them out. */
const FAIR_WEATHER = new Set<string>([
  "Nice and bright out.",
  "Not a cloud about.",
  "Sun's right overhead.",
  "Shade's worth its weight.",
  "Makes a change from rain.",
  "Too hot to think.",
  "Sit in the shade, then.",
  "Nice light this evening.",
]);

/** `lines` without the dry-day ones when it rains, unless that would leave nothing. */
function forWeather(lines: readonly string[], rainy: boolean | undefined): readonly string[] {
  if (!rainy) return lines;
  const kept = lines.filter((line) => !FAIR_WEATHER.has(line) && !line.includes("Lovely out"));
  return kept.length > 0 ? kept : lines;
}

/** Replies that suit any opener. */
const GENERIC_REPLY = [
  "Mm, true enough.", "I was just thinking that.", "Funny you should say.", "Can't argue with that.", "That's about right.", "Hadn't thought of it.",
  "You're not wrong.", "I'd say so.", "Is that so?", "Well, there you go.", "That's the way of it.", "Hm. Fair point.",
];

const BUSY = ["Busy, though.", "Never a dull moment.", "Mustn't grumble.", "Same as ever.", "Can't complain, can I?"];

const CLOSERS: Record<Exclude<Period, "night">, readonly string[]> = {
  dawn: ["Better get on before it gets busy.", "I'll leave you to your morning.", "See you later, then.", "Mind the cold."],
  morning: ["Best get on.", "Can't stand about all day.", "Good talking.", "Off I go, then."],
  midday: ["Lunch won't wait.", "Better find some shade.", "Right, off I go.", "Mind the sun."],
  afternoon: ["Can't stand about.", "Mind how you go.", "See you around.", "Back to it."],
  evening: ["Home before dark.", "Mind the lamps going out.", "Evening to you, then.", "Sleep well."],
};

const FARMER_OPEN = ["Have you seen the new farmer?", "That's the one who took on the old Homestead.", "Look who's come over the bridge.", "Funny to see a farmer on our square."];
const FARMER_REPLY = ["Hear they've got the beds going already.", "Gives the place some life.", "Bit of fresh blood never hurts.", "I'll say hello, once they're closer."];

const MARKET_OPEN = ["Market day. The whole square's out.", "Never seen so many people on the stalls.", "Market day always fills the place."];
const MARKET_REPLY = ["It does me good to see it.", "Takes me an hour to get through.", "Best day of the week."];

const WORKING: Record<string, string> = { water: "watering", harvest: "picking", chop: "chopping wood", fish: "fishing" };

const VOICE_OPENERS: Record<Voice, readonly string[]> = {
  warm: ["Ah, ", "Well, ", "Oh, "],
  brisk: ["Right. ", "Well. ", ""],
  dry: ["", "Well, ", "Suppose "],
  shy: ["Oh... ", "Um, ", ""],
  bright: ["Oh! ", "Ha, ", ""],
  gruff: ["Hm. ", "Aye, ", ""],
  gentle: ["Oh, ", "Well now, ", ""],
  wry: ["", "Funny, ", "Naturally, "],
};

const VOICE_TAILS: Record<Voice, readonly string[]> = {
  warm: ["", "", ", friend."],
  brisk: ["", "", ""],
  dry: ["", " I suppose.", ""],
  shy: ["", "", "..."],
  bright: ["", "!", ""],
  gruff: ["", "", ""],
  gentle: ["", ", dear.", ""],
  wry: ["", " Naturally.", ""],
};

/** Whether a line opens with "I" or a person's name, which keep their capital after a lead-in. */
function keepsCapital(text: string): boolean {
  const first = text.split(/[\s,.!?']/)[0];
  return first === "I" || Object.hasOwn(PERSONAS, first.toLowerCase());
}

/** A person's name as the player reads it (./display-names.ts). */
const cap = (name: string) => displayName(name);

/** What the farmer can ask someone who stops to talk: small talk, or what is going on around town. */
export type Ask = "chat" | "news";

/** Lines for the third time round and after: a friendly way of ending it. */
const WRAP_UP = ["Well, I'll let you get on, farmer.", "Can't stand about all day. Good talking.", "That's enough from me. Mind how you go.", "Better get back to it. See you around."];

export class TownTalk {
  /** How many times the farmer has talked to each person today. */
  private spoken = new Map<string, number>();
  /** The last handful of things each person said, so nobody repeats themselves. */
  private recent = new Map<string, string[]>();
  /** How many times each pair has talked today, and the day they were counted on. */
  private met = new Map<string, number>();
  private metDay = -1;
  /** The kinds of thing each pair last talked about, so a second chat takes a different tack. */
  private lastKind = new Map<string, string>();

  constructor(private readonly random: () => number) {}

  /** Starts a fresh day's count of who has met whom. */
  setDay(day: number): void {
    if (day === this.metDay) return;
    this.metDay = day;
    this.met.clear();
    this.spoken.clear();
  }

  metTimes(a: string, b: string): number {
    return this.met.get(pairKey(a, b)) ?? 0;
  }

  noteMet(a: string, b: string): void {
    const key = pairKey(a, b);
    this.met.set(key, (this.met.get(key) ?? 0) + 1);
  }

  private pick<T>(list: readonly T[], speaker?: string): T {
    const recent = speaker ? (this.recent.get(speaker) ?? []) : [];
    const fresh = list.filter((item) => typeof item !== "string" || !recent.includes(item));
    if (fresh.length > 0) return fresh[Math.floor(this.random() * fresh.length)];
    // Everything on offer was said lately: bring back whichever was said longest ago.
    let oldest = list[0];
    let oldestAt = Number.POSITIVE_INFINITY;
    for (const item of list) {
      const at = typeof item === "string" ? recent.lastIndexOf(item) : -1;
      if (at < oldestAt) {
        oldest = item;
        oldestAt = at;
      }
    }
    return oldest;
  }

  private remember(speaker: string, text: string): void {
    const recent = this.recent.get(speaker) ?? [];
    recent.push(text);
    while (recent.length > 14) recent.shift();
    this.recent.set(speaker, recent);
  }

  /** Dresses a plain line in the speaker's own voice, and notes it as said. */
  private say(speaker: string, plain: string, dress = true): string {
    const persona = PERSONAS[speaker] ?? FALLBACK;
    this.remember(speaker, plain);
    let text = plain;
    // Only longer remarks get a voice: a quick "Morning." stays as it is.
    if (dress && plain.length > 22) {
      const start = this.random() < 0.3 ? this.pick(VOICE_OPENERS[persona.voice]) : "";
      if (start) text = start + (start.endsWith(". ") || keepsCapital(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
      const tail = this.random() < 0.3 ? this.pick(VOICE_TAILS[persona.voice]) : "";
      if (tail) text = text.replace(/[.!?]$/, "") + tail;
    }
    if (!/[.!?…]$/.test(text)) text += ".";
    return text;
  }

  // ------------------------------------------------------------------ greetings in passing

  /**
   * A word as two people pass: one greets, and most of the time the other answers. Short, so it fits over a
   * walking head without stopping them.
   */
  greeting(a: string, b: string, moment: Moment): { who: string; text: string }[] {
    const period = periodOf(moment.hour);
    if (period === "night") return [];
    const other = cap(b);
    const again = moment.metToday > 0;
    const marketDay = ((Math.floor(moment.day) % 7) + 7) % 7 === 6;
    const lines: string[] = again
      ? [`Back again, ${other}?`, "We keep running into each other.", `${other}. Twice in one day.`]
      : {
          dawn: [`Up early, ${other}.`, "Morning. Early one.", `${other}! Barely light.`],
          morning: [`Morning, ${other}.`, "Morning!", `Good morning, ${other}.`, `Morning. Lovely out, ${other}.`],
          midday: [`${other}. Had lunch yet?`, "Midday already.", `Hello, ${other}.`],
          afternoon: [`Afternoon, ${other}.`, `${other}. Keeping busy?`, "Afternoon!"],
          evening: [`Evening, ${other}.`, "Evening. Heading home?", `${other}. Nearly done for the day.`],
        }[period];
    if (marketDay && !again) lines.push(`Busy day, ${other}!`, "Market day. Mind the crowd.");
    const first = this.say(a, this.pick(forWeather(lines, moment.rainy), a), false);
    const out = [{ who: a, text: first }];
    if (this.random() < 0.75) {
      const echo = { dawn: "Morning.", morning: "Morning.", midday: "Afternoon.", afternoon: "Afternoon.", evening: "Evening." }[period];
      const replies = again
        ? ["Seems so.", "Small town.", "Can't avoid you."]
        : ["And to you.", echo, "Hello there.", "You too.", `${cap(a)}.`, "Hello, hello."];
      out.push({ who: b, text: this.say(b, this.pick(replies, b), false) });
    }
    return out;
  }

  /**
   * What someone says when the farmer stops them and picks a choice, or null at night. Small talk goes
   * deeper each time round (the hour or the place, then their work, then something they care about, then a
   * friendly goodbye); news is what is going on: who is about and what they are doing, the market, the
   * place they are keeping, what their trade is seeing. No two answers in a row are the same line.
   */
  answer(speaker: string, ask: Ask, moment: Moment): { text: string; done: boolean } | null {
    const period = periodOf(moment.hour);
    if (period === "night") return null;
    const persona = PERSONAS[speaker] ?? FALLBACK;
    const place = PLACES[moment.place ?? ""];
    const times = this.spoken.get(speaker) ?? 0;
    this.spoken.set(speaker, times + 1);
    // After the third answer they have had their say: the choices close and the next tap starts with a goodbye.
    const reply = (text: string) => ({ text, done: times >= 2 });
    if (ask === "chat") {
      if (times === 0) return reply(this.say(speaker, this.pick(place && this.random() < 0.5 ? place.open : forWeather(PERIOD_OPEN[period], moment.rainy), speaker)));
      if (times === 1) return reply(this.say(speaker, this.pick(persona.work, speaker)));
      if (times === 2) return reply(this.say(speaker, persona.fond ? `I do love ${persona.fond}. Never get tired of it.` : this.pick(BUSY, speaker)));
      return { text: this.say(speaker, this.pick(WRAP_UP, speaker)), done: true };
    }
    const choices: string[] = [];
    const third = this.thirdParty(moment, [speaker]);
    if (third) choices.push(describeNearby(third), describeNearby(third));
    const homestead = moment.nearby.find((n) => ["ray", "pierre", "ivy"].includes(n.name));
    if (homestead) choices.push(`${cap(homestead.name)}'s over from the Homestead today.`);
    if (((Math.floor(moment.day) % 7) + 7) % 7 === 6) choices.push(...MARKET_OPEN);
    if (place) choices.push(...place.open);
    choices.push(...persona.work);
    // A short bus is what the whole town is talking about, so it crowds the rest out.
    if (moment.shelvesBare) {
      const sore = ["The bus left short last time. Shelves are thin.", "Hardly a thing on the shelves. That bus never filled.", "Wish the bus had come back full. We're scraping by."];
      choices.push(...sore, ...sore, ...sore);
    }
    return reply(this.say(speaker, this.pick(choices, speaker)));
  }

  /** What someone says as the farmer comes near. Their own trade comes up now and then. */
  toFarmer(speaker: string, moment: Moment): string | null {
    const period = periodOf(moment.hour);
    if (period === "night") return null;
    const persona = PERSONAS[speaker] ?? FALLBACK;
    if (persona.offer && this.random() < 0.5) return this.say(speaker, this.pick(persona.offer, speaker));
    const hello: Record<Exclude<Period, "night">, readonly string[]> = {
      dawn: ["Up early, farmer.", "Early start, farmer.", "Morning, farmer."],
      morning: ["Morning, farmer.", "Good morning!", "Morning. Beautiful day."],
      midday: ["Afternoon, farmer.", "Hello there.", "Hot out, isn't it."],
      afternoon: ["Afternoon, farmer.", "Hello, farmer.", "Afternoon!"],
      evening: ["Evening, farmer.", "Getting late, farmer.", "Evening to you."],
    };
    return this.say(speaker, this.pick(hello[period], speaker));
  }

  // ------------------------------------------------------------------ a chat

  /**
   * Two people stop to talk. Who opens, what about, and how it goes depend on the moment; it is two to five
   * lines. Returns the same shape as the written chats, so the walkers play it the same way.
   */
  chat(a: string, b: string, moment: Moment): Chat | null {
    const period = periodOf(moment.hour);
    if (period === "night") return null;
    const key = pairKey(a, b);
    const [opener, replier] = this.random() < 0.5 ? [a, b] : [b, a];
    const lead = PERSONAS[opener] ?? FALLBACK;
    const kinds = this.kindsFor(opener, replier, moment).filter((kind) => kind !== this.lastKind.get(key));
    const kind = this.pick(kinds.length > 0 ? kinds : ["period"]);
    this.lastKind.set(key, kind);

    const plain: [string, string][] = [];
    const op = (who: string, text: string) => plain.push([who, text]);
    const other = cap(replier);
    const third = this.thirdParty(moment, [a, b]);

    switch (kind) {
      case "place": {
        const place = PLACES[moment.place ?? ""];
        if (!place) return this.fallbackChat(opener, replier, period, moment.rainy);
        op(opener, this.pick(place.open, opener));
        op(replier, this.pick([...place.reply, ...GENERIC_REPLY], replier));
        if (this.random() < 0.5) op(opener, this.pick(lead.work, opener));
        break;
      }
      case "work": {
        op(opener, this.pick(lead.work, opener));
        const mine = PERSONAS[replier] ?? FALLBACK;
        op(replier, this.random() < 0.5 ? this.pick(GENERIC_REPLY, replier) : this.pick(mine.work, replier));
        if (this.random() < 0.4) op(opener, this.pick(BUSY, opener));
        break;
      }
      case "gossip": {
        if (!third) return this.fallbackChat(opener, replier, period, moment.rainy);
        const about = describeNearby(third);
        op(opener, about);
        op(replier, this.pick([`That's ${cap(third.name)} for you.`, "Leave them to it.", "Someone ought to give them a hand.", `Seems ${cap(third.name)} never stops.`, "Wonder where they're off to.", "Always something, with that one."], replier));
        if (this.random() < 0.4) op(opener, this.pick(GENERIC_REPLY, opener));
        break;
      }
      case "market": {
        op(opener, this.pick(MARKET_OPEN, opener));
        op(replier, this.pick(MARKET_REPLY, replier));
        const homestead = moment.nearby.find((n) => ["ray", "pierre", "ivy"].includes(n.name));
        if (homestead && this.random() < 0.7) op(opener, `${cap(homestead.name)}'s over from the Homestead, look.`);
        break;
      }
      case "farmer": {
        op(opener, this.pick(FARMER_OPEN, opener));
        op(replier, this.pick(FARMER_REPLY, replier));
        break;
      }
      case "weather": {
        op(opener, this.pick(RAIN_OPEN, opener));
        op(replier, this.pick(RAIN_REPLY.length > 0 ? RAIN_REPLY : GENERIC_REPLY, replier));
        break;
      }
      default: {
        const when = forWeather(PERIOD_OPEN[period], moment.rainy);
        op(opener, this.pick(when, opener));
        op(replier, this.random() < 0.6 ? this.pick(forWeather(PERIOD_REPLY[period], moment.rainy), replier) : `${this.pick(GENERIC_REPLY, replier)}`);
      }
    }
    // Sometimes the one who closes the chat gives a reason to leave, or says who they are going to see.
    if (this.random() < 0.55) {
      const closer = plain.length % 2 === 0 ? opener : replier;
      const last = this.random() < 0.3 && third ? `I'll look in on ${cap(third.name)}.` : this.pick(CLOSERS[period], closer);
      op(closer, last);
    }
    const lines: Line[] = [];
    let at = 0;
    for (const [who, text] of plain) {
      const spoken = this.say(who, text.replace(/\{o\}/g, other));
      lines.push({ who, text: spoken, at });
      at += 1300 + spoken.length * 32;
    }
    this.noteMet(a, b);
    return { topic: "town", lines, duration: at };
  }

  /**
   * What they could talk about. A subject the moment has more to say about (the farmer close by, market
   * day, a neighbour in view) is listed more often, and plain talk of the hour is the fallback.
   */
  private kindsFor(a: string, b: string, moment: Moment): string[] {
    const kinds = ["period", "work", "work"];
    if (moment.place && PLACES[moment.place]) kinds.push("place", "place", "place");
    if (this.thirdParty(moment, [a, b])) kinds.push("gossip", "gossip", "gossip");
    if (((Math.floor(moment.day) % 7) + 7) % 7 === 6) kinds.push("market", "market", "market", "market");
    if (moment.farmerNear) kinds.push("farmer", "farmer", "farmer", "farmer");
    if (moment.rainy && RAIN_OPEN.length > 0) kinds.push("weather", "weather", "weather");
    return kinds;
  }

  private thirdParty(moment: Moment, exclude: readonly string[]): Nearby | null {
    const candidates = moment.nearby.filter((n) => !exclude.includes(n.name));
    if (candidates.length === 0) return null;
    return candidates[Math.floor(this.random() * candidates.length)];
  }

  private fallbackChat(opener: string, replier: string, period: Exclude<Period, "night">, rainy?: boolean): Chat {
    const first = this.say(opener, this.pick(forWeather(PERIOD_OPEN[period], rainy), opener));
    const second = this.say(replier, this.pick(forWeather(PERIOD_REPLY[period], rainy), replier));
    return {
      topic: "town",
      lines: [
        { who: opener, text: first, at: 0 },
        { who: replier, text: second, at: 1300 + first.length * 32 },
      ],
      duration: 2600 + (first.length + second.length) * 32,
    };
  }
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("|");
}

/** A line about what someone else is up to, from where they are and what they are doing. */
function describeNearby(n: Nearby): string {
  const name = cap(n.name);
  const place = n.place ? PLACES[n.place]?.name : undefined;
  const work = WORKING[n.doing];
  if (work && place) return `${name}'s been ${work} by ${place} all morning.`;
  if (work) return `${name}'s out ${work} again.`;
  if (n.doing === "walk") return `${name} just went past in a hurry.`;
  if (place) return `${name}'s over at ${place} again.`;
  return `${name} looks busy over there.`;
}
