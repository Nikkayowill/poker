/** What the Town Square's people say to each other, made up as they go. */

import { displayName } from "@/lib/stackacres/display-names";
import type { Chat, Line } from "./npc-talk";
import type { InstitutionId } from "@/lib/stackacres/institutions";
import { calendar } from "@/lib/stackacres/regional";
import type { RevivalStages } from "@/lib/stackacres/revival";
import { gatheringNow } from "@/lib/stackacres/gatherings";
import { pairExchanges, pairStory } from "./town-pairs";

type Period = "dawn" | "morning" | "midday" | "afternoon" | "evening" | "night";

function periodOf(hour: number): Period {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h >= 22) return "night";
  if (h < 7.5) return "dawn";
  if (h < 11) return "morning";
  if (h < 14) return "midday";
  if (h < 17.5) return "afternoon";
  return "evening";
}

export interface Nearby {
  name: string;
  doing: string;
  place?: string;
}

export interface Moment {
  hour: number;
  day: number;
  place?: string;
  nearby: readonly Nearby[];
  farmerNear: boolean;
  metToday: number;
  /** Whether these two are both in among a gathering. Left out, the hour alone decides. */
  atGathering?: boolean;
  shelvesBare?: boolean;
  rainy?: boolean;
  /** What the farmer has done for the town so far. */
  revival?: RevivalStages;
  delivered?: number;
  /** How much of someone's own story has settled, for what pairs of friends say to each other. */
  chapters?: (name: string) => number;
}

/** The gathering these two are at. People still on their way to one talk as on any day. */
function gatheringFor(moment: Moment) {
  return moment.atGathering === false ? null : gatheringNow(moment.day, moment.hour, moment.rainy ?? false);
}

type Voice = "warm" | "brisk" | "dry" | "shy" | "bright" | "gruff" | "gentle" | "wry";

interface Persona {
  voice: Voice;
  work: readonly string[];
  offer?: readonly string[];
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
  ada: {
    voice: "dry",
    work: ["Hall's warm. That's why I'm here.", "Don't need help. Thanks, though.", "Board says blankets are short again.", "I'm fine. Really."],
  },
  bruno: {
    voice: "wry",
    work: ["Slow day. Best kind.", "Bakery, grocery, docks. That's my route.", "Work's done by noon. I like it that way.", "Fresh air beats any office."],
  },
  dev: {
    voice: "brisk",
    work: ["Beans want staking. Somebody tell Luis.", "Soil's too wet. Wait two days.", "Walked the bridge twice. Good for the legs.", "We used to plant by the moon. Still works."],
  },
  elsie: {
    voice: "shy",
    work: ["Warm dough rises faster. That's the yeast.", "There's a cat by the bakery. I named her.", "I like it quiet here in the mornings.", "Butter should be cold for biscuits."],
  },
  gemma: {
    voice: "brisk",
    work: ["That coat's worn thin. Bring it by.", "Hemmed three interview suits today.", "Wool's the best thing for winter.", "Stand up straight. We'll get you hired."],
    offer: ["The Supply Board takes blankets. Bring some.", "Cloth and wool keep this town warm, farmer.", "Got a cured pelt? That's a winter coat."],
  },
  jonah: {
    voice: "bright",
    work: ["Catfish were bitin' like crazy this mornin'!", "River's my best friend. Don't tell nobody.", "Caught three. Lost two. Still a good day!", "Shelter kitchen gets my best fish."],
  },
  kiko: {
    voice: "warm",
    work: ["One rep, one day at a time.", "Shoulders back. Good posture is free.", "Stretch first. Always stretch first.", "Strong body, strong mind. Both together."],
  },
  luis: {
    voice: "gentle",
    work: ["Tomatoes are almost there. Patience.", "Ten minutes and I'll teach you to plant.", "Garden boxes go to the Market today.", "Always got seeds in my pocket."],
    offer: ["Fresh greens go far. The board takes them.", "Spare vegetables? Families need them."],
  },
  maya: {
    voice: "bright",
    work: ["You rush the dough, you get a brick.", "Up at four. Ovens don't light themselves.", "Give people time to rise. Like bread.", "One more coffee and I'm a new man."],
  },
  pablo: {
    voice: "wry",
    work: ["Odds say rain by Friday.", "Hauled cloth for Gemma all week.", "Supply Board reads like an odds sheet.", "I hear everything at the inn."],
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
    open: ["Stall's been busy.", "Nobody haggles like they used to.", "A good day for the stalls."],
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
    name: "the Market",
    open: ["The Market's busy again.", "They stock everything these days.", "I only went in for one thing."],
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

const RAIN_OPEN: readonly string[] = [
  "Proper soaker today.",
  "Rain again. Good for the gardens.",
  "Should've brought a coat.",
  "Everyone's under the awnings.",
  "Puddles everywhere by the stalls.",
  "Smells like wet stone out here.",
];
const RAIN_REPLY: readonly string[] = [
  "The gardens will thank it.",
  "I'm drenched already.",
  "Stay dry, now.",
  "It'll blow over by supper.",
  "Good day for soup.",
  "Mind the puddles.",
];

const FAIR_WEATHER = new Set<string>([
  "Nice and bright out.",
  "Not a cloud about.",
  "Sun's right overhead.",
  "Makes a change from rain.",
  "Nice light this evening.",
  "Morning. Beautiful day.",
]);

/** Said on a dry summer's day only. */
const HOT_WEATHER = new Set<string>([
  "Shade's worth its weight.",
  "Too hot to think.",
  "Sit in the shade, then.",
  "Better find some shade.",
  "Mind the sun.",
  "Hot out, isn't it.",
]);

function forWeather(lines: readonly string[], { rainy, day }: Pick<Moment, "rainy" | "day">): readonly string[] {
  const hot = !rainy && calendar(day).name === "Summer";
  const kept = lines.filter((line) => (hot || !HOT_WEATHER.has(line)) && (!rainy || (!FAIR_WEATHER.has(line) && !line.includes("Lovely out"))));
  return kept.length > 0 ? kept : lines;
}

const GENERIC_REPLY = [
  "Mm, true enough.", "I was just thinking that.", "Funny you should say.", "Can't argue with that.", "That's about right.", "Hadn't thought of it.",
  "You're not wrong.", "I'd say so.", "Is that so?", "Well, there you go.", "That's the way of it.", "Hm. Fair point.",
];

const CLOSERS: Record<Exclude<Period, "night">, readonly string[]> = {
  dawn: ["Better get on before it gets busy.", "I'll leave you to your morning.", "See you later, then.", "Mind the cold."],
  morning: ["Best get on.", "Can't stand about all day.", "Good talking.", "Off I go, then."],
  midday: ["Lunch won't wait.", "Better find some shade.", "Right, off I go.", "Mind the sun."],
  afternoon: ["Can't stand about.", "Mind how you go.", "See you around.", "Back to it."],
  evening: ["Home before dark.", "Mind the lamps going out.", "Evening to you, then.", "Sleep well."],
};

const NEW_FARMER = {
  open: ["Have you seen the new farmer?", "That's the one who took on the old Homestead.", "Look who's come over the bridge.", "Funny to see a farmer on our square."],
  reply: ["Hear they've got the beds going already.", "Gives the place some life.", "Bit of fresh blood never hurts.", "I'll say hello, once they're closer."],
};
/** Once the town has had something off the farm, or a repair paid for, the farmer is no longer news. */
const KNOWN_FARMER = {
  open: ["There's our farmer.", "Look, the farmer's in town.", "I always know that walk. That's our farmer."],
  reply: ["About time. I was going to say hello.", "Good to see them out.", "One of us now, that one.", "Nice to have them about."],
};
const FARMER_FED = ["That's who's been filling the Supply Board.", "There was something off that farm in my supper."];
const FARMER_MENDED: readonly { at: InstitutionId; open: string }[] = [
  { at: "shelter", open: "That's who got the shelter fixed up." },
  { at: "grocery", open: "The Market would still be patched with tape without that one." },
  { at: "gym", open: "Gym's open again, thanks to our farmer over there." },
  { at: "safety", open: "That's the farmer who got the station running." },
];

function aboutFarmer({ revival, delivered = 0 }: Moment): { open: readonly string[]; reply: readonly string[] } {
  const mended = FARMER_MENDED.filter(({ at }) => (revival?.[at] ?? 0) > 0).map(({ open }) => open);
  if (mended.length === 0 && delivered === 0) return NEW_FARMER;
  return { open: [...KNOWN_FARMER.open, ...(delivered > 0 ? FARMER_FED : []), ...mended], reply: KNOWN_FARMER.reply };
}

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

function keepsCapital(text: string): boolean {
  const first = text.split(/[\s,.!?']/)[0];
  return first === "I" || Object.hasOwn(PERSONAS, first.toLowerCase());
}

const cap = (name: string) => displayName(name);

export class TownTalk {
  private spoken = new Map<string, number>();
  private recent = new Map<string, string[]>();
  private met = new Map<string, number>();
  private metDay = -1;
  private lastKind = new Map<string, string>();

  constructor(private readonly random: () => number) {}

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

  private say(speaker: string, plain: string, dress = true): string {
    const persona = PERSONAS[speaker] ?? FALLBACK;
    this.remember(speaker, plain);
    let text = plain;
    if (dress && plain.length > 22) {
      const start = this.random() < 0.3 ? this.pick(VOICE_OPENERS[persona.voice]) : "";
      if (start) text = start + (start.endsWith(". ") || keepsCapital(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
      const tail = this.random() < 0.3 ? this.pick(VOICE_TAILS[persona.voice]) : "";
      if (tail) text = text.replace(/[.!?]$/, "") + tail;
    }
    if (!/[.!?…]$/.test(text)) text += ".";
    return text;
  }

  greeting(a: string, b: string, moment: Moment): { who: string; text: string }[] {
    const period = periodOf(moment.hour);
    if (period === "night") return [];
    const other = cap(b);
    const again = moment.metToday > 0;
    const marketDay = ((Math.floor(moment.day) % 7) + 7) % 7 === 6;
    // At a gathering nobody is heading home or nearly done for the day: they have all just got here.
    const gathered = gatheringFor(moment) !== null;
    const lines: string[] = again
      ? [`Back again, ${other}?`, "We keep running into each other.", `${other}. Twice in one day.`]
      : gathered ? [`${other}! You made it.`, `There you are, ${other}.`, `Good to see you, ${other}.`, "Budge up, would you?"] : {
          dawn: [`Up early, ${other}.`, "Morning. Early one.", `${other}! Barely light.`],
          morning: [`Morning, ${other}.`, "Morning!", `Good morning, ${other}.`, `Morning. Lovely out, ${other}.`],
          midday: [`${other}. Had lunch yet?`, "Midday already.", `Hello, ${other}.`],
          afternoon: [`Afternoon, ${other}.`, `${other}. Keeping busy?`, "Afternoon!"],
          evening: [`Evening, ${other}.`, "Evening. Heading home?", `${other}. Nearly done for the day.`],
        }[period];
    if (marketDay && !again && !gathered) lines.push(`Busy day, ${other}!`, "Market day. Mind the crowd.");
    const first = this.say(a, this.pick(forWeather(lines, moment), a), false);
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
    return this.say(speaker, this.pick(forWeather(hello[period], moment), speaker));
  }

  chat(a: string, b: string, moment: Moment): Chat | null {
    const period = periodOf(moment.hour);
    if (period === "night") return null;
    const key = pairKey(a, b);
    const [opener, replier] = this.random() < 0.5 ? [a, b] : [b, a];
    const lead = PERSONAS[opener] ?? FALLBACK;
    const kinds = this.kindsFor(opener, replier, moment).filter((kind) => kind !== this.lastKind.get(key));
    const kind = this.pick(kinds.length > 0 ? kinds : ["period"]);
    this.lastKind.set(key, kind);
    if (kind === "pair") {
      const told = this.pairChat(a, b, moment);
      if (told) return told;
    }

    const plain: [string, string][] = [];
    const op = (who: string, text: string) => plain.push([who, text]);
    const other = cap(replier);
    const third = this.thirdParty(moment, [a, b]);

    switch (kind) {
      case "place": {
        const place = PLACES[moment.place ?? ""];
        if (!place) return this.fallbackChat(opener, replier, period, moment);
        op(opener, this.pick(place.open, opener));
        op(replier, this.pick([...place.reply, ...GENERIC_REPLY], replier));
        if (this.random() < 0.5) op(opener, this.pick(lead.work, opener));
        break;
      }
      case "work": {
        op(opener, this.pick(lead.work, opener));
        const mine = PERSONAS[replier] ?? FALLBACK;
        op(replier, this.random() < 0.5 ? this.pick(GENERIC_REPLY, replier) : this.pick(mine.work, replier));
        break;
      }
      case "gossip": {
        if (!third) return this.fallbackChat(opener, replier, period, moment);
        const about = describeNearby(third);
        op(opener, about);
        op(replier, this.pick([`That's ${cap(third.name)} for you.`, "Leave them to it.", "Someone ought to give them a hand.", `Seems ${cap(third.name)} never stops.`, "Wonder where they're off to.", "Always something, with that one."], replier));
        if (this.random() < 0.4) op(opener, this.pick(GENERIC_REPLY, opener));
        break;
      }
      case "gathering": {
        const gathering = gatheringFor(moment);
        if (!gathering) return this.fallbackChat(opener, replier, period, moment);
        op(opener, this.pick(gathering.open, opener));
        op(replier, this.pick(gathering.reply, replier));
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
        const said = aboutFarmer(moment);
        op(opener, this.pick(said.open, opener));
        op(replier, this.pick(said.reply, replier));
        break;
      }
      case "weather": {
        op(opener, this.pick(RAIN_OPEN, opener));
        op(replier, this.pick(RAIN_REPLY.length > 0 ? RAIN_REPLY : GENERIC_REPLY, replier));
        break;
      }
      default: {
        const when = forWeather(PERIOD_OPEN[period], moment);
        op(opener, this.pick(when, opener));
        op(replier, this.random() < 0.6 ? this.pick(forWeather(PERIOD_REPLY[period], moment), replier) : `${this.pick(GENERIC_REPLY, replier)}`);
      }
    }
    if (this.random() < 0.55) {
      const closer = plain.length % 2 === 0 ? opener : replier;
      const last = this.random() < 0.3 && third ? `I'll look in on ${cap(third.name)}.` : this.pick(forWeather(CLOSERS[period], moment), closer);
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

  /** Their own words, said as written: no voice is laid over them. */
  private pairChat(a: string, b: string, moment: Moment): Chat | null {
    const story = pairStory(a, b);
    if (!story) return null;
    const exchanges = pairExchanges(story, moment.day, moment.chapters ?? (() => 0));
    const last = this.lastPair.get(pairKey(a, b));
    const fresh = exchanges.filter((exchange) => exchange[0].text !== last);
    const exchange = this.pick(fresh.length > 0 ? fresh : exchanges);
    this.lastPair.set(pairKey(a, b), exchange[0].text);
    const lines: Line[] = [];
    let at = 0;
    for (const { who, text } of exchange) {
      lines.push({ who, text: this.say(who, text, false), at });
      at += 1300 + text.length * 32;
    }
    this.noteMet(a, b);
    return { topic: "town", lines, duration: at };
  }

  private lastPair = new Map<string, string>();

  private kindsFor(a: string, b: string, moment: Moment): string[] {
    const kinds = ["period", "work", "work"];
    if (pairStory(a, b)) kinds.push("pair", "pair", "pair", "pair", "pair");
    if (moment.place && PLACES[moment.place]) kinds.push("place", "place", "place");
    if (this.thirdParty(moment, [a, b])) kinds.push("gossip", "gossip", "gossip");
    if (gatheringFor(moment)) return ["gathering", "gathering", "gathering", ...(pairStory(a, b) ? ["pair", "pair"] : []), "work"];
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

  private fallbackChat(opener: string, replier: string, period: Exclude<Period, "night">, moment: Moment): Chat {
    const first = this.say(opener, this.pick(forWeather(PERIOD_OPEN[period], moment), opener));
    const second = this.say(replier, this.pick(forWeather(PERIOD_REPLY[period], moment), replier));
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

function describeNearby(n: Nearby): string {
  const name = cap(n.name);
  const place = n.place ? PLACES[n.place]?.name : undefined;
  const work = WORKING[n.doing];
  if (work && place) return `${name}'s been ${work} by ${place} a good while.`;
  if (work) return `${name}'s out ${work} again.`;
  if (n.doing === "walk") return `${name} just went past in a hurry.`;
  if (place) return `${name}'s over at ${place} again.`;
  return `${name} looks busy over there.`;
}
